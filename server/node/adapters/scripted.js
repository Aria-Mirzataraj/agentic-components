// A pretend model that needs no API key and no network: it takes part in the real agent loop like any model, so the
// whole server can be tried and tested offline. The same as server/python/adapters/scripted.py.
//
//     "time"           calls get_time, then reports the result
//     "note: <text>"   calls save_note (which needs approval), then reports what happened
//     anything else    explains itself

import { reasoningDelta, suggestions, textDelta, toolCall } from "../agentic-protocol.js"

/** @typedef {import("../agentic-protocol.js").ChatEvent} ChatEvent */
/** @typedef {import("../agentic-protocol.js").Message} Message */
/** @typedef {import("../agent.js").Tool} Tool */

const sleep = (/** @type {number} */ ms) => new Promise((resolve) => setTimeout(resolve, ms))

export class ScriptedModel {
    /** @param {{ pace?: number }} [options] milliseconds between words */
    constructor({ pace = 30 } = {}) {
        this.pace = pace
    }

    /** @param {string} text @returns {AsyncGenerator<ChatEvent>} */
    async *words(text) {
        for (const word of text.split(" ")) {
            yield textDelta(`${word} `)
            if (this.pace) await sleep(this.pace)
        }
    }

    /**
     * @param {Message[]} messages
     * @param {Tool[]} tools
     * @returns {AsyncGenerator<ChatEvent>}
     */
    async *turn(messages, tools) {
        const reply = /** @type {Message} */ (messages.at(-1))
        const question = messages.findLast((m) => m.role === "user")
        const asked = question?.parts.map((p) => (p.type === "text" ? p.text : "")).join("") ?? ""
        const calls = /** @type {import("../../../client/core/protocol.js").ToolCallPart[]} */ (reply.parts.filter((p) => p.type === "tool_call"))
        const available = new Set(tools.map((tool) => tool.name))

        const last = calls.at(-1)
        if (last) {
            // Tools have run: answer from their results.
            if (last.status === "denied") yield* this.words("Okay, I didn't do that.")
            else if (last.status === "error") yield* this.words(`The ${last.name} tool failed: ${String(last.output)}`)
            else yield* this.words(`Done. The ${last.name} tool returned \`${JSON.stringify(last.output)}\`.`)
            return
        }
        const lowered = asked.toLowerCase()
        if (lowered.includes("time") && available.has("get_time")) {
            yield reasoningDelta("I can't know the time myself, so I'll ask the clock tool.")
            yield toolCall("call_time", "get_time", { timezone: "UTC" })
        } else if (lowered.includes("note:") && available.has("save_note")) {
            yield toolCall("call_note", "save_note", { text: asked.split(":").slice(1).join(":").trim() })
        } else {
            yield* this.words("I'm the scripted model: I run offline and only know two things. Ask me the time, or say `note: buy milk`.")
            yield suggestions(["What time is it?", "note: buy milk"])
        }
    }
}
