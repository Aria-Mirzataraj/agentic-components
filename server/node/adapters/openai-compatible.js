// Any model served through an OpenAI-compatible Chat Completions API (OpenAI, Ollama, LM Studio, vLLM, OpenRouter and
// more), through the official `openai` package. The same adapter as server/python/adapters/openai_compatible.py; see
// that file for the base URLs of common providers.
//
//     npm install openai

import OpenAI from "openai"
import { error, reasoningDelta, textDelta, toolCall } from "../agentic-protocol.js"

/** @typedef {import("../agentic-protocol.js").ChatEvent} ChatEvent */
/** @typedef {import("../agentic-protocol.js").Message} Message */
/** @typedef {import("../agent.js").Tool} Tool */

/** @param {any} part */
const resultContent = (part) => (!("output" in part) ? "The tool call did not finish." : typeof part.output === "string" ? part.output : JSON.stringify(part.output))

/**
 * One assistant message as Chat Completions entries: text, tool calls, and a "tool" entry per result.
 * @param {Message} message
 * @returns {any[]}
 */
export function assistantMessages(message) {
    /** @type {any[]} */
    const out = []
    let text = ""
    /** @type {any[]} */
    let calls = []
    for (const part of [...message.parts, { type: "end" }]) {
        if (part.type === "tool_call") {
            calls.push(part)
            continue
        }
        if (calls.length > 0) {
            out.push({
                role: "assistant",
                content: text || null,
                tool_calls: calls.map((c) => ({ id: c.id, type: "function", function: { name: c.name, arguments: JSON.stringify(c.input ?? {}) } }))
            })
            for (const c of calls) out.push({ role: "tool", tool_call_id: c.id, content: resultContent(c) })
            text = ""
            calls = []
        }
        if (part.type === "text" && "text" in part) text += part.text
    }
    if (text) out.push({ role: "assistant", content: text })
    return out
}

/** @param {Message[]} messages @param {string} system */
export function toMessages(messages, system) {
    return [
        { role: "system", content: system },
        ...messages.flatMap((message) =>
            message.role === "user" ? [{ role: "user", content: message.parts.map((p) => (p.type === "text" ? p.text : "")).join("") }] : assistantMessages(message)
        )
    ]
}

export class OpenAICompatibleModel {
    /**
     * @param {string} model
     * @param {{ system?: string; baseURL?: string; apiKey?: string; client?: OpenAI }} [options]
     */
    constructor(model, { system = "You are a helpful assistant.", baseURL, apiKey, client } = {}) {
        this.model = model
        this.system = system
        this.client = client ?? new OpenAI({ ...(baseURL ? { baseURL } : {}), ...(apiKey ? { apiKey } : {}) })
    }

    /**
     * @param {Message[]} messages
     * @param {Tool[]} tools
     * @returns {AsyncGenerator<ChatEvent>}
     */
    async *turn(messages, tools) {
        /** @type {any} */
        const params = { model: this.model, messages: toMessages(messages, this.system), stream: true }
        if (tools.length > 0)
            params.tools = tools.map((tool) => ({ type: "function", function: { name: tool.name, description: tool.description, parameters: tool.inputSchema } }))

        // Tool calls arrive in pieces, each tagged with the index of the call it belongs to.
        /** @type {Map<number, { id: string; name: string; arguments: string }>} */
        const pending = new Map()
        let finish = null
        const stream = /** @type {AsyncIterable<any>} */ (/** @type {unknown} */ (await this.client.chat.completions.create(params)))
        for await (const chunk of stream) {
            const choice = chunk.choices?.[0]
            if (!choice) continue
            const delta = choice.delta ?? {}
            // Some servers stream reasoning in a field the official API does not have; its name varies.
            const thinking = delta.reasoning_content ?? delta.reasoning
            if (typeof thinking === "string" && thinking) yield reasoningDelta(thinking)
            if (delta.content) yield textDelta(delta.content)
            for (const piece of delta.tool_calls ?? []) {
                const call = pending.get(piece.index) ?? { id: "", name: "", arguments: "" }
                call.id = piece.id ?? call.id
                call.name += piece.function?.name ?? ""
                call.arguments += piece.function?.arguments ?? ""
                pending.set(piece.index, call)
            }
            finish = choice.finish_reason ?? finish
        }

        if (finish === "length") {
            yield error("The answer was too long to finish.")
            return
        }
        for (const [index, call] of [...pending].sort(([a], [b]) => a - b)) {
            let input
            try {
                input = JSON.parse(call.arguments || "{}")
            } catch {
                input = { _unparsed: call.arguments } // the loop's schema check reports this back to the model
            }
            yield toolCall(call.id || `call_${index}`, call.name, input)
        }
    }
}
