// A chat: the conversation, plus the actions a person can take on it. It is a small store with no framework in it:
// `getState()` reads the conversation, `subscribe()` is told when it changes, and the actions change it. React,
// Vue, Svelte, a web component or a few lines of plain DOM code can all draw from it, which is why the views in this
// repository stay thin.
//
// One answer runs at a time. Stopping or resetting aborts it, and an answer that has been replaced can no longer change
// the conversation, so a slow, abandoned answer never writes into a new one.

import { applyEvent, endReply, pendingApprovals, startReply } from "./conversation.js"

/** @typedef {import("./protocol.js").Message} Message */
/** @typedef {import("./protocol.js").Input} Input */
/** @typedef {import("./protocol.js").Transport} Transport */
/** @typedef {import("./protocol.js").ChatEvent} ChatEvent */

/**
 * A guard reads what the person typed before it is sent and can add events to the reply at once, such as a notice. It
 * runs in the page, so it is a net under the server's own judgement, never a replacement for it.
 *
 * @typedef {(text: string) => ChatEvent[]} Guard
 */

/**
 * @typedef {{ messages: readonly Message[]; busy: boolean }} ChatState
 *
 * @typedef {{
 *     getState: () => ChatState;
 *     subscribe: (listener: () => void) => () => void;
 *     send: (text: string) => boolean;
 *     approve: (toolCallId: string, approved: boolean) => void;
 *     retry: () => void;
 *     stop: () => void;
 *     reset: () => void
 * }} Chat
 */

const FAILED = "That answer could not be loaded."

/**
 * @param {{ transport: Transport; guards?: Guard[] }} options
 * @returns {Chat}
 */
export function createChat({ transport, guards = [] }) {
    /** @type {ChatState} */
    let state = { messages: [], busy: false }
    /** @type {Set<() => void>} */
    const listeners = new Set()
    /** @type {AbortController | null} */
    let current = null
    /** What the last answer was asked from, so a retry can ask again. @type {{ before: readonly Message[]; input: Input } | null} */
    let last = null
    let nextId = 0
    const id = () => `m${++nextId}`

    /** @param {ChatState} next */
    const set = (next) => {
        state = next
        for (const listener of listeners) listener()
    }
    /** @param {Message} reply */
    const setReply = (reply) => set({ ...state, messages: [...state.messages.slice(0, -1), reply] })

    /** @param {Input} input */
    async function run(input) {
        const before = state.messages
        last = { before, input }
        let messages = startReply(before, input, { userId: id(), replyId: id() })
        let reply = /** @type {Message} */ (messages.at(-1))
        if (input.type === "text") for (const guard of guards) for (const event of guard(input.text)) reply = applyEvent(reply, event)
        messages = [...messages.slice(0, -1), reply]
        set({ messages, busy: true })

        const controller = new AbortController()
        current = controller
        const live = () => current === controller
        /** @type {Parameters<typeof endReply>[1]} */
        let ending = "cut_off"
        try {
            // The server gets the conversation as it was before this action, and the action itself.
            for await (const event of transport.send({ messages: [...before], input, signal: controller.signal })) {
                if (!live() || controller.signal.aborted) break
                reply = applyEvent(reply, event)
                setReply(reply)
            }
            if (controller.signal.aborted) ending = "stopped"
        } catch {
            ending = controller.signal.aborted ? "stopped" : { failed: FAILED }
        }
        if (!live()) return
        current = null
        set({ messages: [...state.messages.slice(0, -1), endReply(reply, ending)], busy: false })
    }

    const stop = () => current?.abort()

    return {
        getState: () => state,
        subscribe(listener) {
            listeners.add(listener)
            return () => listeners.delete(listener)
        },
        send(raw) {
            const text = raw.trim()
            if (text === "" || state.busy || pendingApprovals(state.messages).length > 0) return false
            void run({ type: "text", text })
            return true
        },
        approve(toolCallId, approved) {
            if (state.busy) return
            void run({ type: "approval", tool_call_id: toolCallId, approved })
        },
        retry() {
            const reply = state.messages.at(-1)
            if (state.busy || !last || reply?.role !== "assistant" || (reply.status !== "error" && reply.status !== "stopped")) return
            state = { ...state, messages: last.before }
            void run(last.input)
        },
        stop,
        reset() {
            stop()
            current = null
            last = null
            set({ messages: [], busy: false })
        }
    }
}
