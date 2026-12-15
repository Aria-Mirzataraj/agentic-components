// Claude, through Anthropic's official SDK. The same adapter as server/python/adapters/anthropic_adapter.py; read that
// file's opening comment for why each assistant turn is saved in `state` and replayed unchanged.
//
//     npm install @anthropic-ai/sdk
//     export ANTHROPIC_API_KEY=...        # or sign in once with `ant auth login`

import Anthropic from "@anthropic-ai/sdk"
import { error, notice, reasoningDelta, state, textDelta, toolCall } from "../agentic-protocol.js"

/** @typedef {import("../agentic-protocol.js").ChatEvent} ChatEvent */
/** @typedef {import("../agentic-protocol.js").Message} Message */
/** @typedef {import("../agent.js").Tool} Tool */
/** @typedef {{ role: "user" | "assistant"; content: any }} Turn */

export const DEFAULT_MODEL = "claude-opus-5-5"
const STATE_KEY = "anthropic"

// Server-side fallback: if the model declines a request on policy grounds, the API retries it on a fallback model
// within the same call. Remove both to have declined requests simply stop.
const FALLBACK_BETA = "server-side-fallback-2026-07-01"
const FALLBACKS = "default"

/** Blocks this adapter saves in `state` and accepts back. Anything else means the state was edited. */
const KNOWN_BLOCKS = new Set(["text", "thinking", "redacted_thinking", "tool_use", "tool_result", "fallback"])

/** @param {Tool} tool */
const toolDefinition = (tool) => ({
    name: tool.name,
    description: tool.description,
    input_schema: tool.inputSchema,
    // Stream large arguments as they are written. The loop checks every call against its schema before running it.
    eager_input_streaming: true
})

/**
 * The tool_result for a tool_call part. A call that never finished still needs a result: the API requires every
 * tool_use to be answered.
 * @param {any} part
 */
function resultBlock(part) {
    if (!("output" in part)) return { type: "tool_result", tool_use_id: part.id, content: "The tool call did not finish.", is_error: true }
    const content = typeof part.output === "string" ? part.output : JSON.stringify(part.output)
    return part.status === "error" || part.status === "denied"
        ? { type: "tool_result", tool_use_id: part.id, content, is_error: true }
        : { type: "tool_result", tool_use_id: part.id, content }
}

/**
 * An assistant message rebuilt from its parts, for messages without a usable saved state.
 * @param {Message["parts"]} parts
 * @returns {Turn[]}
 */
function turnsFromParts(parts) {
    /** @type {Turn[]} */
    const turns = []
    /** @type {any[]} */
    let content = []
    /** @type {any[]} */
    let calls = []
    for (const part of /** @type {any[]} */ ([...parts, { type: "end" }])) {
        if (part.type === "tool_call") {
            calls.push(part)
            content.push({ type: "tool_use", id: part.id, name: part.name, input: part.input ?? {} })
            continue
        }
        if (calls.length > 0) {
            turns.push({ role: "assistant", content }, { role: "user", content: calls.map(resultBlock) })
            content = []
            calls = []
        }
        if (part.type === "text" && "text" in part && part.text) content.push({ type: "text", text: part.text })
    }
    if (content.length > 0) turns.push({ role: "assistant", content })
    return turns
}

/** @param {Message} message @returns {Turn[] | null} */
function savedTurns(message) {
    const saved = /** @type {any} */ (message.state)?.[STATE_KEY]
    if (!Array.isArray(saved) || saved.length === 0) return null
    const valid = saved.every(
        (turn) =>
            (turn?.role === "user" || turn?.role === "assistant") &&
            Array.isArray(turn.content) &&
            turn.content.every((/** @type {any} */ block) => KNOWN_BLOCKS.has(block?.type))
    )
    return valid ? saved.map((turn) => ({ ...turn })) : null
}

/**
 * An assistant message as Messages API turns: saved ones when present, else rebuilt from the parts, plus the results
 * of any tools the last turn asked for that ran afterwards.
 * @param {Message} message
 * @returns {Turn[]}
 */
export function assistantTurns(message) {
    const turns = savedTurns(message) ?? turnsFromParts(message.parts)
    const last = turns.at(-1)
    if (last?.role === "assistant") {
        const ids = last.content.filter((/** @type {any} */ b) => b.type === "tool_use").map((/** @type {any} */ b) => b.id)
        const parts = new Map(message.parts.filter((p) => p.type === "tool_call").map((p) => [/** @type {any} */ (p).id, p]))
        if (ids.length > 0) turns.push({ role: "user", content: ids.map((/** @type {string} */ id) => resultBlock(parts.get(id) ?? { id })) })
    }
    return turns
}

/** @param {Message[]} messages @returns {Turn[]} */
export function toMessages(messages) {
    return messages.flatMap((message) =>
        message.role === "user"
            ? [{ role: /** @type {const} */ ("user"), content: message.parts.map((p) => (p.type === "text" ? p.text : "")).join("") }]
            : assistantTurns(message)
    )
}

/**
 * The assistant's content as it must be sent back: unchanged, except that after a mid-answer fallback only text is
 * kept from before the last `fallback` block, which stays in place.
 * @param {any[]} content
 */
export function echoContent(content) {
    const last = content.findLastIndex((block) => block.type === "fallback")
    return last === -1 ? content : [...content.slice(0, last).filter((block) => block.type === "text"), ...content.slice(last)]
}

/** A block without its empty fields (`citations: null` and the like), so what is saved is only what was said. */
const tidy = (/** @type {Record<string, unknown>} */ block) => Object.fromEntries(Object.entries(block).filter(([, v]) => v !== null && v !== undefined))

export class AnthropicModel {
    /**
     * @param {{ model?: string; system?: string; maxTokens?: number; effort?: "low" | "medium" | "high" | "xhigh" | "max"; client?: Anthropic }} [options]
     */
    constructor({ model = DEFAULT_MODEL, system = "You are a helpful assistant.", maxTokens = 64000, effort, client } = {}) {
        this.model = model
        this.system = system
        this.maxTokens = maxTokens
        this.effort = effort
        this.client = client ?? new Anthropic()
    }

    /**
     * @param {Message[]} messages
     * @param {Tool[]} tools
     * @returns {AsyncGenerator<ChatEvent>}
     */
    async *turn(messages, tools) {
        const reply = /** @type {Message} */ (messages.at(-1))
        const earlier = reply.role === "assistant" ? assistantTurns(reply) : []
        /** @type {any} */
        const params = {
            model: this.model,
            max_tokens: this.maxTokens,
            system: this.system,
            messages: toMessages(messages),
            // Reasoning is shown as a summary; without "summarized" the thinking text would be empty.
            thinking: { type: "adaptive", display: "summarized" },
            betas: [FALLBACK_BETA],
            fallbacks: FALLBACKS
        }
        if (tools.length > 0) params.tools = tools.map(toolDefinition)
        if (this.effort) params.output_config = { effort: this.effort }

        const stream = this.client.beta.messages.stream(params)
        for await (const event of stream) {
            if (event.type !== "content_block_delta") continue
            if (event.delta.type === "text_delta") yield textDelta(event.delta.text)
            else if (event.delta.type === "thinking_delta") yield reasoningDelta(event.delta.thinking)
        }
        const final = await stream.finalMessage()

        const content = echoContent(final.content.map((block) => tidy(/** @type {any} */ (block))))
        if (final.stop_reason === "refusal") yield notice("warning", "The model declined to answer this", { body: "Try asking in a different way." })
        else if (final.stop_reason === "max_tokens") yield error("The answer was too long to finish.")
        else for (const block of content) if (block.type === "tool_use") yield toolCall(String(block.id), String(block.name), block.input)
        yield state({ [STATE_KEY]: [...earlier, { role: "assistant", content }] })
    }
}
