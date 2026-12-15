// The conversation as a pure state machine: every change is an action, so it is tested without a browser. It lives in
// memory only. Nothing here, or anywhere in the kit, writes a conversation to storage.
import type { ChatEvent, ChatMessage } from "./types.ts"

export type ChatState = {
    messages: readonly ChatMessage[]
    /** True while an answer is arriving. */
    busy: boolean
}

export type ChatAction =
    | { type: "asked"; userId: string; replyId: string; text: string; urgent: boolean }
    | { type: "event"; event: ChatEvent }
    | { type: "settled"; outcome: "done" | "stopped" | "error" }
    /** Ask the last question again, in place of the reply that failed or was stopped. */
    | { type: "retried"; replyId: string }
    | { type: "reset" }

export const initialState: ChatState = { messages: [], busy: false }

const reply = (id: string, urgent: boolean): ChatMessage => ({
    id,
    role: "assistant",
    text: "",
    status: "streaming",
    urgent,
    sources: [],
    suggestions: []
})

function applyEvent(message: ChatMessage, event: ChatEvent): ChatMessage {
    switch (event.type) {
        case "text":
            return { ...message, text: message.text + event.delta }
        case "sources":
            return { ...message, sources: event.sources }
        case "urgent":
            return { ...message, urgent: true }
        case "suggestions":
            return { ...message, suggestions: event.items }
    }
}

/** Change the reply in progress, which is always the last message while busy. */
function withReply(state: ChatState, change: (message: ChatMessage) => ChatMessage): ChatState {
    const last = state.messages.at(-1)
    if (!state.busy || !last) return state
    return { ...state, messages: [...state.messages.slice(0, -1), change(last)] }
}

export function reduce(state: ChatState, action: ChatAction): ChatState {
    switch (action.type) {
        case "asked": {
            const user: ChatMessage = { ...reply(action.userId, false), role: "user", text: action.text, status: "done" }
            return { messages: [...state.messages, user, reply(action.replyId, action.urgent)], busy: true }
        }
        case "event":
            return withReply(state, (message) => applyEvent(message, action.event))
        case "settled":
            return { ...withReply(state, (message) => ({ ...message, status: action.outcome })), busy: false }
        case "retried": {
            const last = state.messages.at(-1)
            if (state.busy || !last || last.role !== "assistant") return state
            return { messages: [...state.messages.slice(0, -1), reply(action.replyId, last.urgent)], busy: true }
        }
        case "reset":
            return initialState
    }
}

/** The question a retry asks again: the last thing the person said. */
export function lastQuestion(messages: readonly ChatMessage[]): string | undefined {
    return messages.findLast((message) => message.role === "user")?.text
}

const words = (text: string): string =>
    ` ${text
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim()} `

/** True when the text holds one of the phrases as whole words, whatever the case or punctuation between them. */
export function matchesRedFlag(text: string, redFlags: readonly string[]): boolean {
    const haystack = words(text)
    return redFlags.some((flag) => words(flag).trim() !== "" && haystack.includes(words(flag)))
}
