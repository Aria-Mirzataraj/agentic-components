// The conversation as pure functions: a message and an event in, a new message out. Nothing here touches the network,
// the page or a clock, so every rule of the protocol can be tested by feeding it the examples in protocol/examples.
//
// Messages are never changed in place. Each function returns a new object, and an untouched message keeps its old
// identity, so a view can tell what changed with a cheap `===` and redraw only that.

/** @typedef {import("./protocol.js").Message} Message */
/** @typedef {import("./protocol.js").Part} Part */
/** @typedef {import("./protocol.js").Input} Input */
/** @typedef {import("./protocol.js").ChatEvent} ChatEvent */
/** @typedef {import("./protocol.js").ToolCallPart} ToolCallPart */

export const CUT_OFF_MESSAGE = "The answer was cut off before it finished."

/** @param {unknown} value @returns {value is Record<string, unknown>} */
const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value)
/** @param {unknown} value @returns {value is string} */
const isString = (value) => typeof value === "string"
/** @param {unknown} value @returns {string | undefined} */
const optionalString = (value) => (isString(value) ? value : undefined)

/** @param {unknown} value */
function noticeActions(value) {
    if (!Array.isArray(value)) return undefined
    return value
        .filter((action) => isObject(action) && isString(action.label))
        .map((action) => ({ label: action.label, detail: optionalString(action.detail), href: optionalString(action.href) }))
}

/**
 * Turns parsed JSON from a server into an event, or null when it is not one this client understands. What a server
 * sends is untrusted: a field of the wrong type is dropped here rather than breaking the view later. Unknown event
 * types are ignored on purpose, so a newer server can add events without breaking this client.
 *
 * @param {unknown} value
 * @returns {ChatEvent | null}
 */
export function toEvent(value) {
    if (!isObject(value)) return null
    switch (value.type) {
        case "text.delta":
        case "reasoning.delta":
            return isString(value.text) ? { type: value.type, text: value.text } : null
        case "tool.call":
            return isString(value.id) && isString(value.name)
                ? { type: "tool.call", id: value.id, name: value.name, input: value.input ?? {} }
                : null
        case "approval.request":
            return isString(value.tool_call_id)
                ? { type: "approval.request", tool_call_id: value.tool_call_id, reason: optionalString(value.reason) }
                : null
        case "tool.result":
            return isString(value.tool_call_id)
                ? { type: "tool.result", tool_call_id: value.tool_call_id, output: value.output, is_error: value.is_error === true }
                : null
        case "citation":
            return isString(value.title)
                ? { type: "citation", title: value.title, detail: optionalString(value.detail), url: optionalString(value.url) }
                : null
        case "notice": {
            const level = value.level === "warning" || value.level === "urgent" ? value.level : "info"
            return isString(value.title)
                ? { type: "notice", level, title: value.title, body: optionalString(value.body), actions: noticeActions(value.actions) }
                : null
        }
        case "suggestions":
            return Array.isArray(value.items) ? { type: "suggestions", items: value.items.filter(isString) } : null
        case "state":
            return { type: "state", data: value.data }
        case "error":
            return { type: "error", message: isString(value.message) ? value.message : "Something went wrong." }
        case "done":
            return { type: "done" }
        default:
            return null
    }
}

/** Drops the keys whose value is undefined, so optional fields that were never set do not appear in the JSON. */
/** @template {object} T @param {T} value @returns {T} */
function compact(value) {
    return /** @type {T} */ (Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)))
}

/**
 * Adds to the end of a message's parts: `delta` text joins the last part when it is the same kind, so a stream of
 * small pieces becomes one paragraph, and text after a tool call becomes a new part below it.
 *
 * @param {Part[]} parts
 * @param {"text" | "reasoning"} type
 * @param {string} delta
 * @returns {Part[]}
 */
function appendText(parts, type, delta) {
    const last = parts.at(-1)
    if (last && last.type === type) return [...parts.slice(0, -1), { type, text: last.text + delta }]
    return [...parts, { type, text: delta }]
}

/**
 * @param {Part[]} parts
 * @param {string} id
 * @param {(part: ToolCallPart) => ToolCallPart} change
 * @returns {Part[]}
 */
function updateToolCall(parts, id, change) {
    return parts.map((part) => (part.type === "tool_call" && part.id === id ? change(part) : part))
}

/**
 * Applies one event to the reply it belongs to. This function is the protocol's meaning: the table in
 * protocol/README.md and this switch say the same thing.
 *
 * @param {Message} message
 * @param {ChatEvent} event
 * @returns {Message}
 */
export function applyEvent(message, event) {
    const parts = message.parts
    switch (event.type) {
        case "text.delta":
        case "reasoning.delta":
            return { ...message, parts: appendText(parts, event.type === "text.delta" ? "text" : "reasoning", event.text) }
        case "tool.call":
            return {
                ...message,
                parts: [...parts, { type: "tool_call", id: event.id, name: event.name, input: event.input, status: "running" }]
            }
        case "approval.request":
            return {
                ...message,
                parts: updateToolCall(parts, event.tool_call_id, (part) =>
                    compact({ ...part, status: "awaiting_approval", approval_reason: event.reason })
                )
            }
        case "tool.result":
            return {
                ...message,
                parts: updateToolCall(parts, event.tool_call_id, (part) => ({
                    ...part,
                    output: event.output,
                    status: part.status === "denied" ? "denied" : event.is_error ? "error" : "done"
                }))
            }
        case "citation":
            return { ...message, parts: [...parts, compact({ type: "citation", title: event.title, detail: event.detail, url: event.url })] }
        case "notice":
            return {
                ...message,
                parts: [
                    ...parts,
                    compact({ type: "notice", level: event.level, title: event.title, body: event.body, actions: event.actions?.map(compact) })
                ]
            }
        case "suggestions":
            return { ...message, parts: [...parts.filter((part) => part.type !== "suggestions"), { type: "suggestions", items: event.items }] }
        case "state":
            return { ...message, state: event.data }
        case "error":
            return { ...message, parts: [...parts, { type: "error", message: event.message }] }
        case "done":
            return { ...message, status: parts.some((part) => part.type === "error") ? "error" : "done" }
    }
}

/**
 * The conversation as it stands the moment the person acts, before the server has answered. A typed message adds the
 * person's message and an empty reply. An approval reopens the last reply instead, with the tool call already marked,
 * so the screen responds at once.
 *
 * @param {readonly Message[]} messages
 * @param {Input} input
 * @param {{ userId: string; replyId: string }} ids
 * @returns {Message[]}
 */
export function startReply(messages, input, ids) {
    if (input.type === "text") {
        return [
            ...messages,
            { id: ids.userId, role: "user", status: "done", parts: [{ type: "text", text: input.text }] },
            { id: ids.replyId, role: "assistant", status: "streaming", parts: [] }
        ]
    }
    const last = messages.at(-1)
    const waiting = last?.parts.some((p) => p.type === "tool_call" && p.id === input.tool_call_id && p.status === "awaiting_approval")
    if (!last || last.role !== "assistant" || !waiting) throw new Error(`no tool call ${input.tool_call_id} is waiting for approval`)
    const reopened = {
        ...last,
        status: /** @type {const} */ ("streaming"),
        parts: updateToolCall(last.parts, input.tool_call_id, (part) => ({
            ...part,
            status: input.approved ? "running" : "denied"
        }))
    }
    return [...messages.slice(0, -1), reopened]
}

/**
 * Closes a reply that is still streaming when its stream ends. A reply that already received `done` is left as it is.
 * - `cut_off`: the stream ended without `done`, so the answer is incomplete.
 * - `stopped`: the person pressed stop. What arrived stays.
 * - `{ failed }`: the transport threw, such as a network error.
 *
 * @param {Message} message
 * @param {"cut_off" | "stopped" | { failed: string }} ending
 * @returns {Message}
 */
export function endReply(message, ending) {
    if (message.status !== "streaming") return message
    if (ending === "stopped") return { ...message, status: "stopped" }
    const text = ending === "cut_off" ? CUT_OFF_MESSAGE : ending.failed
    return { ...message, status: "error", parts: [...message.parts, { type: "error", message: text }] }
}

/**
 * The tool calls still waiting for a person. While any are waiting, the conversation cannot move on: the composer is
 * replaced by the approval buttons.
 *
 * @param {readonly Message[]} messages
 * @returns {ToolCallPart[]}
 */
export function pendingApprovals(messages) {
    const last = messages.at(-1)
    if (!last || last.role !== "assistant") return []
    return last.parts.filter(/** @returns {p is ToolCallPart} */ (p) => p.type === "tool_call" && p.status === "awaiting_approval")
}

/**
 * The person's text in a message: what a retry asks again, and what a guard reads.
 *
 * @param {Message} message
 */
export function textOf(message) {
    return message.parts.map((part) => (part.type === "text" ? part.text : "")).join("")
}
