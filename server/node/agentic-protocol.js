// The chat protocol for Node servers: checking requests, building events, and streaming them in either framing.
//
// What an event does to a reply is not repeated here: the server uses the browser's own rules, from
// client/core/conversation.js, so the two cannot disagree. If you copy this folder elsewhere, copy that file with it
// (it has no dependencies) and fix the import path below.
//
// The rules themselves are in protocol/README.md and protocol/schema.json.

import { applyEvent, startReply } from "../../client/core/conversation.js"

export { applyEvent }

/** @typedef {import("../../client/core/protocol.js").Message} Message */
/** @typedef {import("../../client/core/protocol.js").ChatRequest} ChatRequest */
/** @typedef {import("../../client/core/protocol.js").ChatEvent} ChatEvent */
/** @typedef {import("../../client/core/protocol.js").NoticeAction} NoticeAction */

/** The request does not follow the protocol. Answer it with HTTP 400 and this message. */
export class ProtocolError extends Error {}

/** The longest message accepted, in characters. A limit keeps one request from costing a fortune in model tokens. */
export const MAX_TEXT = 8000

/** @param {unknown} value @returns {value is Record<string, any>} */
const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value)

/**
 * Checks a request body (a JSON string, or already parsed) and returns it as a ChatRequest. Everything from a browser
 * is untrusted, so each field is checked once, here, and the rest of the server can rely on the shapes.
 *
 * @param {unknown} body
 * @param {{ maxText?: number }} [options]
 * @returns {ChatRequest}
 */
export function parseRequest(body, { maxText = MAX_TEXT } = {}) {
    if (typeof body === "string") {
        try {
            body = JSON.parse(body)
        } catch (problem) {
            throw new ProtocolError(`the body is not valid JSON: ${problem instanceof Error ? problem.message : ""}`)
        }
    }
    if (!isObject(body)) throw new ProtocolError("the body must be a JSON object with 'messages' and 'input'")
    const { messages, input } = body
    if (!Array.isArray(messages)) throw new ProtocolError("'messages' must be a list")
    messages.forEach((message, n) => {
        if (!isObject(message)) throw new ProtocolError(`messages[${n}] must be an object`)
        if (typeof message.id !== "string" || (message.role !== "user" && message.role !== "assistant"))
            throw new ProtocolError(`messages[${n}] needs a string 'id' and a 'role' of 'user' or 'assistant'`)
        if (!Array.isArray(message.parts) || !message.parts.every((part) => isObject(part) && typeof part.type === "string"))
            throw new ProtocolError(`messages[${n}].parts must be a list of objects with a 'type'`)
    })
    if (!isObject(input)) throw new ProtocolError("'input' must be an object")
    if (input.type === "text") {
        if (typeof input.text !== "string" || input.text.trim() === "") throw new ProtocolError("a text input needs non-empty 'text'")
        if (input.text.length > maxText) throw new ProtocolError(`the message is longer than ${maxText} characters`)
        return { messages, input: { type: "text", text: input.text } }
    }
    if (input.type === "approval") {
        if (typeof input.tool_call_id !== "string" || typeof input.approved !== "boolean")
            throw new ProtocolError("an approval input needs a string 'tool_call_id' and a boolean 'approved'")
        const last = messages.at(-1)
        const waiting = last?.role === "assistant" && last.parts.some((/** @type {any} */ p) => p.type === "tool_call" && p.id === input.tool_call_id && p.status === "awaiting_approval")
        if (!waiting) throw new ProtocolError(`no tool call ${input.tool_call_id} is waiting for approval in the last message`)
        return { messages, input: { type: "approval", tool_call_id: input.tool_call_id, approved: input.approved } }
    }
    throw new ProtocolError("'input.type' must be 'text' or 'approval'")
}

/**
 * Splits a request into the conversation before the reply, and the reply to build. The same rules as the browser's
 * startReply: a typed message adds the question and an empty reply; an approval reopens the last reply.
 *
 * @param {ChatRequest} request
 * @returns {{ history: Message[]; reply: Message }}
 */
export function beginReply(request) {
    const messages = startReply(request.messages, request.input, { userId: "question", replyId: "reply" })
    return { history: messages.slice(0, -1), reply: /** @type {Message} */ (messages.at(-1)) }
}

// ------------------------------------------------------------------------------------------------------------ events
// Small builders, so a typo in an event's shape is a typo in a function name, which the editor catches.

/** @param {string} text @returns {ChatEvent} */
export const textDelta = (text) => ({ type: "text.delta", text })
/** @param {string} text @returns {ChatEvent} */
export const reasoningDelta = (text) => ({ type: "reasoning.delta", text })
/** @param {string} id @param {string} name @param {unknown} input @returns {ChatEvent} */
export const toolCall = (id, name, input) => ({ type: "tool.call", id, name, input: input ?? {} })
/** @param {string} toolCallId @param {string} [reason] @returns {ChatEvent} */
export const approvalRequest = (toolCallId, reason) => (reason === undefined ? { type: "approval.request", tool_call_id: toolCallId } : { type: "approval.request", tool_call_id: toolCallId, reason })
/** @param {string} toolCallId @param {unknown} output @param {{ isError?: boolean }} [options] @returns {ChatEvent} */
export const toolResult = (toolCallId, output, { isError = false } = {}) =>
    isError ? { type: "tool.result", tool_call_id: toolCallId, output, is_error: true } : { type: "tool.result", tool_call_id: toolCallId, output }
/** @param {string} title @param {{ detail?: string; url?: string }} [more] @returns {ChatEvent} */
export const citation = (title, more = {}) => ({ type: "citation", title, ...more })
/** @param {"info" | "warning" | "urgent"} level @param {string} title @param {{ body?: string; actions?: NoticeAction[] }} [more] @returns {ChatEvent} */
export const notice = (level, title, more = {}) => ({ type: "notice", level, title, ...more })
/** @param {string[]} items @returns {ChatEvent} */
export const suggestions = (items) => ({ type: "suggestions", items })
/** @param {unknown} data @returns {ChatEvent} */
export const state = (data) => ({ type: "state", data })
/** @param {string} message @returns {ChatEvent} */
export const error = (message) => ({ type: "error", message })

// ----------------------------------------------------------------------------------------------------------- framing

/**
 * How events are separated on the wire. See docs/concepts/wire-framing.md.
 * @typedef {{ mediaType: string; encode: (event: ChatEvent) => string }} Framing
 */

/** One JSON object per line. The easiest to read with curl. @type {Framing} */
export const NDJSON = { mediaType: "application/x-ndjson", encode: (event) => `${JSON.stringify(event)}\n` }

/** Server-Sent Events. The likeliest to get through proxies unbuffered. @type {Framing} */
export const SSE = { mediaType: "text/event-stream", encode: (event) => `data: ${JSON.stringify(event)}\n\n` }

/** SSE when the client accepts it, otherwise NDJSON. @param {string | undefined | null} accept */
export const chooseFraming = (accept) => (accept?.includes("text/event-stream") ? SSE : NDJSON)

/** Headers to send with every streamed answer. The second asks nginx-like proxies not to hold the response back. */
export const STREAM_HEADERS = { "cache-control": "no-cache", "x-accel-buffering": "no" }

/**
 * The events as text, always ending with a done event. A failure becomes a short, safe error for the person; the real
 * error goes to the server's log, since provider errors can hold details a visitor should not see.
 *
 * @param {AsyncIterable<ChatEvent>} events
 * @param {Framing} framing
 * @returns {AsyncGenerator<string>}
 */
export async function* streamEvents(events, framing) {
    try {
        for await (const event of events) {
            if (event.type === "done") break
            yield framing.encode(event)
        }
    } catch (problem) {
        console.error("the answer failed:", problem)
        yield framing.encode(error("Something went wrong while answering. Please try again."))
    }
    yield framing.encode({ type: "done" })
}
