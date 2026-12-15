// The Node server, tested from the outside: the browser's own chat (client/core) talks to it over real HTTP, so this
// checks the whole path a person's message takes, approvals included. Every event is also checked against the schema.
import { readFileSync, readdirSync } from "node:fs"
import Ajv from "ajv/dist/2020.js"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { createChat } from "../../client/core/chat.js"
import { httpTransport } from "../../client/core/transports.js"
import { readEvents } from "../../client/core/stream.js"
import { ScriptedModel } from "./adapters/scripted.js"
import { checkInput, runAgent } from "./agent.js"
import { applyEvent, beginReply, parseRequest, toolCall } from "./agentic-protocol.js"
import { createChatServer } from "./server.js"
import { EXAMPLE_TOOLS } from "./tools.js"

const schema = JSON.parse(readFileSync(new URL("../../protocol/schema.json", import.meta.url), "utf8"))
const ajv = new Ajv({ strict: false })
ajv.addSchema(schema, "protocol")
const isEvent = ajv.compile({ $ref: "protocol#/$defs/Event" })

let server
let url
beforeAll(async () => {
    server = createChatServer(new ScriptedModel({ pace: 0 }))
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))
    url = `http://127.0.0.1:${server.address().port}/chat`
})
afterAll(() => server.close())

const settled = (chat) =>
    new Promise((resolve) => {
        const off = chat.subscribe(() => {
            if (!chat.getState().busy) (off(), resolve(chat.getState()))
        })
    })

describe("the browser chat against the Node server", () => {
    it("answers with a tool call", async () => {
        const chat = createChat({ transport: httpTransport({ url }) })
        chat.send("What time is it?")
        const { messages } = await settled(chat)
        expect(messages.at(-1).parts.map((p) => p.type)).toEqual(["reasoning", "tool_call", "text"])
        expect(messages.at(-1).parts[1].status).toBe("done")
    })

    it("waits for approval, then finishes the same message", async () => {
        const chat = createChat({ transport: httpTransport({ url }) })
        chat.send("note: buy milk")
        let { messages } = await settled(chat)
        expect(messages.at(-1).parts[0].status).toBe("awaiting_approval")
        chat.approve("call_note", true)
        ;({ messages } = await settled(chat))
        expect(messages).toHaveLength(2)
        expect(messages.at(-1).parts[0]).toMatchObject({ status: "done", output: { saved: true } })
    })

    it("sends events that follow the schema, in either framing", async () => {
        for (const accept of ["text/event-stream", "application/x-ndjson"]) {
            const response = await fetch(url, { method: "POST", headers: { accept }, body: JSON.stringify({ messages: [], input: { type: "text", text: "time" } }) })
            expect(response.headers.get("content-type")).toBe(accept)
            for await (const event of readEvents(response)) expect(isEvent(event), JSON.stringify(event)).toBe(true)
        }
    })

    it("refuses a malformed request with a reason", async () => {
        const response = await fetch(url, { method: "POST", body: "{}" })
        expect(response.status).toBe(400)
        expect(await response.json()).toEqual({ error: "'messages' must be a list" })
    })
})

describe("protocol examples", () => {
    const folder = new URL("../../protocol/examples/", import.meta.url)
    for (const name of readdirSync(folder).filter((n) => n.endsWith(".json"))) {
        it(`accepts the request in ${name}`, () => {
            const example = JSON.parse(readFileSync(new URL(name, folder), "utf8"))
            expect(parseRequest(JSON.stringify(example.request))).toEqual(example.request)
        })
    }
})

describe("runAgent", () => {
    const run = async (model, options) => {
        const request = { messages: [], input: { type: "text", text: "hi" } }
        const events = []
        for await (const event of runAgent(request, model, EXAMPLE_TOOLS, options)) events.push(event)
        let { reply } = beginReply(request)
        for (const event of events) reply = applyEvent(reply, event)
        return { events, reply }
    }

    it("reports invalid and unknown tool calls to the model", async () => {
        const confused = {
            async *turn(messages) {
                if (messages.at(-1).parts.length > 0) return
                yield toolCall("a", "save_note", { text: 4 })
                yield toolCall("b", "launch_rockets", {})
            }
        }
        const { reply } = await run(confused)
        expect(reply.parts.map((p) => p.output)).toEqual(["Invalid call: input.text should be a string", "Invalid call: There is no tool called launch_rockets."])
    })

    it("stops after maxSteps", async () => {
        const loops = { async *turn(messages) { yield toolCall(`c${messages.at(-1).parts.length}`, "get_time", {}) } }
        const { events } = await run(loops, { maxSteps: 3 })
        expect(events.filter((e) => e.type === "tool.call")).toHaveLength(3)
        expect(events.at(-1).type).toBe("notice")
    })

    it("checks tool input against its schema", () => {
        const schema = { type: "object", properties: { n: { type: "integer" }, mode: { enum: ["a"] } }, required: ["n"] }
        expect(checkInput(schema, { n: 1, mode: "a" })).toBeNull()
        expect(checkInput(schema, {})).toBe("input.n is missing")
        expect(checkInput(schema, { n: 1.5 })).toBe("input.n should be a integer")
        expect(checkInput(schema, { n: 1, mode: "b" })).toBe('input.mode should be one of ["a"]')
    })
})
