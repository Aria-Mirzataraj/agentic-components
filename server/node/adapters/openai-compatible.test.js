import { describe, expect, it } from "vitest"
import { runAgent } from "../agent.js"
import { EXAMPLE_TOOLS } from "../tools.js"
import { OpenAICompatibleModel } from "./openai-compatible.js"

/** A fake client that plays back one list of chunks per call, and records what was sent. */
function fakeClient(...responses) {
    const sent = []
    return {
        sent,
        chat: {
            completions: {
                async create(params) {
                    sent.push(params)
                    const chunks = responses.shift()
                    return (async function* () {
                        yield* chunks
                    })()
                }
            }
        }
    }
}
const chunk = (delta, finish = null) => ({ choices: [{ delta, finish_reason: finish }] })

describe("OpenAICompatibleModel", () => {
    it("reassembles a streamed tool call and sends its result back", async () => {
        const client = fakeClient(
            [
                chunk({ reasoning: "Need the clock." }),
                chunk({ tool_calls: [{ index: 0, id: "c1", function: { name: "get_time", arguments: '{"time' } }] }),
                chunk({ tool_calls: [{ index: 0, function: { arguments: 'zone": "UTC"}' } }] }, "tool_calls")
            ],
            [chunk({ content: "It is noon." }, "stop")]
        )
        const events = []
        for await (const event of runAgent({ messages: [], input: { type: "text", text: "time?" } }, new OpenAICompatibleModel("m", { client }), EXAMPLE_TOOLS))
            events.push(event)
        expect(events.map((e) => e.type)).toEqual(["reasoning.delta", "tool.call", "tool.result", "text.delta"])
        expect(events[1].input).toEqual({ timezone: "UTC" })
        const second = client.sent[1].messages
        expect(second[2].tool_calls[0].function).toEqual({ name: "get_time", arguments: '{"timezone":"UTC"}' })
        expect(second[3]).toMatchObject({ role: "tool", tool_call_id: "c1" })
    })
})
