import { useState, type FormEvent, type KeyboardEvent } from "react"
import type { Message } from "./message"

/**
 * The box where a person writes a message.
 *
 * Input:  disabled      true while sending should wait, for example while the AI is still answering
 *         placeholder   the grey text shown while the box is empty
 * Output: onSend(message)   called with { role: "user", content: "what they typed" }
 *
 * Enter sends. Shift + Enter starts a new line.
 */
export function Composer({
    onSend,
    disabled = false,
    placeholder = "Write a message",
    className = ""
}: {
    onSend: (message: Message) => void
    disabled?: boolean
    placeholder?: string
    className?: string
}) {
    const [text, setText] = useState("")
    const canSend = !disabled && text.trim() !== ""

    function send(event?: FormEvent) {
        event?.preventDefault()
        if (!canSend) return
        onSend({ role: "user", content: text.trim() })
        setText("")
    }

    function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
        // isComposing: the person is midway through typing a character with an input method (Japanese, Chinese...).
        if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) send(event)
    }

    return (
        <form onSubmit={send} className={`flex items-end gap-2 p-3 ${className}`}>
            <textarea
                value={text}
                onChange={(event) => setText(event.target.value)}
                onKeyDown={onKeyDown}
                placeholder={placeholder}
                aria-label={placeholder}
                rows={1}
                className="field-sizing-content max-h-40 min-h-10 flex-1 resize-none rounded-xl border border-neutral-300 bg-transparent px-3 py-2 text-sm text-neutral-900 outline-none placeholder:text-neutral-400 focus:border-neutral-500 dark:border-neutral-700 dark:text-neutral-100"
            />
            <button
                type="submit"
                disabled={!canSend}
                className="h-10 rounded-xl bg-neutral-900 px-4 text-sm font-medium text-white disabled:opacity-40 dark:bg-neutral-100 dark:text-neutral-900"
            >
                Send
            </button>
        </form>
    )
}
