// The protocol's examples, replayed. Each file in protocol/examples is a request, the events a server sent back, and
// the message a correct client ends up with. The Python and Node servers replay the same files, so all three agree.
import { readFileSync, readdirSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { applyEvent, endReply, startReply, toEvent } from "./conversation.js"

const folder = new URL("../../protocol/examples/", import.meta.url)
const examples = readdirSync(folder)
    .filter((name) => name.endsWith(".json"))
    .map((name) => ({ name, ...JSON.parse(readFileSync(new URL(name, folder), "utf8")) }))

describe("protocol examples", () => {
    for (const example of examples)
        it(`${example.name}: ${example.description}`, () => {
            const messages = startReply(example.request.messages, example.request.input, { userId: "question", replyId: "reply" })
            let reply = messages.at(-1)
            for (const raw of example.events) {
                const event = toEvent(raw)
                if (event) reply = applyEvent(reply, event)
            }
            expect(endReply(reply, "cut_off")).toEqual(example.result)
        })
})

describe("startReply", () => {
    it("adds the question and an empty reply for typed text", () => {
        const messages = startReply([], { type: "text", text: "Hi" }, { userId: "u", replyId: "r" })
        expect(messages.map((m) => [m.id, m.role, m.status])).toEqual([
            ["u", "user", "done"],
            ["r", "assistant", "streaming"]
        ])
    })

    it("refuses an approval for a tool call that is not waiting", () => {
        expect(() => startReply([], { type: "approval", tool_call_id: "x", approved: true }, { userId: "u", replyId: "r" })).toThrow(
            /no tool call x/
        )
    })
})

describe("toEvent", () => {
    it("drops values that are not events", () => {
        expect(toEvent("text")).toBeNull()
        expect(toEvent({ type: "text.delta", text: 4 })).toBeNull()
        expect(toEvent({ type: "tool.call", name: "x" })).toBeNull()
    })

    it("reads an unknown notice level as info", () => {
        expect(toEvent({ type: "notice", level: "panic", title: "T" })).toMatchObject({ level: "info" })
    })

    it("keeps an untouched message's identity", () => {
        const message = { id: "a", role: "assistant", status: "done", parts: [] }
        expect(endReply(message, "cut_off")).toBe(message)
    })
})
