// The Anthropic adapter through the real SDK, with the network replaced by a fake fetch that answers in the Messages
// API's streaming format. Nothing is sent anywhere and nothing is billed.
import Anthropic from "@anthropic-ai/sdk"
import { describe, expect, it } from "vitest"
import { runAgent } from "../agent.js"
import { EXAMPLE_TOOLS } from "../tools.js"
import { AnthropicModel, echoContent, toMessages } from "./anthropic.js"

const sse = (...events) => events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join("")
const message = { id: "msg", type: "message", role: "assistant", model: "claude-opus-5-5", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 0 } }
const end = (stop) => [{ type: "message_delta", delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 1 } }, { type: "message_stop" }]

const toolTurn = sse(
    { type: "message_start", message },
    { type: "content_block_start", index: 0, content_block: { type: "thinking", thinking: "", signature: "" } },
    { type: "content_block_delta", index: 0, delta: { type: "thinking_delta", thinking: "Use the clock." } },
    { type: "content_block_delta", index: 0, delta: { type: "signature_delta", signature: "SIG" } },
    { type: "content_block_stop", index: 0 },
    { type: "content_block_start", index: 1, content_block: { type: "tool_use", id: "toolu_1", name: "get_time", input: {} } },
    { type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: '{"timezone": "UTC"}' } },
    { type: "content_block_stop", index: 1 },
    ...end("tool_use")
)
const textTurn = sse(
    { type: "message_start", message },
    { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
    { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "It is noon." } },
    { type: "content_block_stop", index: 0 },
    ...end("end_turn")
)

describe("AnthropicModel", () => {
    it("runs a tool loop and replays the signed thinking block unchanged", async () => {
        const bodies = [toolTurn, textTurn]
        const sent = []
        const fetch = async (_url, init) => {
            sent.push({ headers: new Headers(init.headers), body: JSON.parse(init.body) })
            return new Response(bodies.shift(), { headers: { "content-type": "text/event-stream" } })
        }
        const model = new AnthropicModel({ client: new Anthropic({ apiKey: "test", fetch, maxRetries: 0 }) })
        const events = []
        for await (const event of runAgent({ messages: [], input: { type: "text", text: "time?" } }, model, EXAMPLE_TOOLS)) events.push(event)

        expect(events.map((e) => e.type)).toEqual(["reasoning.delta", "tool.call", "state", "tool.result", "text.delta", "state"])
        expect(sent[0].headers.get("anthropic-beta")).toContain("server-side-fallback-2026-07-01")
        expect(sent[0].body).toMatchObject({ model: "claude-opus-5-5", thinking: { type: "adaptive", display: "summarized" }, fallbacks: "default" })
        expect(sent[0].body.tools[0].eager_input_streaming).toBe(true)
        expect(sent[1].body.messages[1]).toEqual({
            role: "assistant",
            content: [
                { type: "thinking", thinking: "Use the clock.", signature: "SIG" },
                { type: "tool_use", id: "toolu_1", name: "get_time", input: { timezone: "UTC" } }
            ]
        })
        expect(sent[1].body.messages[2].content[0]).toMatchObject({ type: "tool_result", tool_use_id: "toolu_1" })
    })

    it("rebuilds a message from its parts when its state was edited", () => {
        const parts = [{ type: "tool_call", id: "t", name: "get_time", input: {}, status: "done", output: "noon" }]
        const edited = { anthropic: [{ role: "assistant", content: [{ type: "image" }] }] }
        expect(toMessages([{ id: "a", role: "assistant", parts, state: edited }])).toEqual([
            { role: "assistant", content: [{ type: "tool_use", id: "t", name: "get_time", input: {} }] },
            { role: "user", content: [{ type: "tool_result", tool_use_id: "t", content: "noon" }] }
        ])
    })

    it("keeps only text before a mid-answer fallback", () => {
        const content = [{ type: "thinking" }, { type: "text", text: "a" }, { type: "fallback" }, { type: "text", text: "b" }]
        expect(echoContent(content)).toEqual([{ type: "text", text: "a" }, { type: "fallback" }, { type: "text", text: "b" }])
    })
})
