// The conversation, driven by a transport. One answer runs at a time; stopping or resetting aborts it, and a run that
// has been replaced can no longer change the conversation.
import { useEffect, useReducer, useRef } from "react"
import { initialState, lastQuestion, matchesRedFlag, reduce } from "./state.ts"
import type { ChatState } from "./state.ts"
import type { ChatMessage, ChatTransport } from "./types.ts"

export type Chat = ChatState & {
    /** Resolves nothing: returns true when the message was accepted, so the composer clears only then. */
    send: (text: string) => boolean
    stop: () => void
    retry: () => void
    reset: () => void
}

export function useChat(transport: ChatTransport, redFlags: readonly string[] = []): Chat {
    const [state, dispatch] = useReducer(reduce, initialState)
    const current = useRef<AbortController | null>(null)
    const nextId = useRef(0)
    const id = (): string => `m${String(nextId.current++)}`

    const run = async (message: string, history: readonly ChatMessage[]): Promise<void> => {
        const controller = new AbortController()
        current.current = controller
        const live = (): boolean => current.current === controller
        let outcome: "done" | "error" = "done"
        try {
            for await (const event of transport.send({ message, history, signal: controller.signal })) {
                if (controller.signal.aborted) break
                dispatch({ type: "event", event })
            }
        } catch {
            outcome = "error"
        }
        if (live()) dispatch({ type: "settled", outcome: controller.signal.aborted ? "stopped" : outcome })
    }

    const stop = (): void => {
        current.current?.abort()
    }

    useEffect(() => stop, [])

    return {
        ...state,
        send: (raw) => {
            const text = raw.trim()
            if (text === "" || state.busy) return false
            dispatch({ type: "asked", userId: id(), replyId: id(), text, urgent: matchesRedFlag(text, redFlags) })
            void run(text, state.messages)
            return true
        },
        stop,
        retry: () => {
            const question = lastQuestion(state.messages)
            if (question === undefined || state.busy) return
            dispatch({ type: "retried", replyId: id() })
            void run(question, state.messages.slice(0, -2))
        },
        reset: () => {
            stop()
            current.current = null
            dispatch({ type: "reset" })
        }
    }
}
