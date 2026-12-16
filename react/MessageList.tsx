import { useEffect, useRef } from "react"
import type { Message } from "./message"

/**
 * Shows a conversation.
 *
 * Input:  messages   the conversation to show. System messages are skipped, because they are instructions
 *                    for the AI and not part of what was said. An assistant message with empty content
 *                    is shown as "still writing".
 * Output: none. It only displays what it is given.
 */
export function MessageList({ messages, className = "" }: { messages: Message[]; className?: string }) {
    const list = useRef<HTMLDivElement>(null)

    // Keep the newest message in view.
    useEffect(() => {
        list.current?.scrollTo({ top: list.current.scrollHeight })
    }, [messages])

    return (
        <div ref={list} role="log" aria-live="polite" className={`flex flex-col gap-3 overflow-y-auto p-4 ${className}`}>
            {messages.map((message, index) => {
                if (message.role === "system") return null
                const mine = message.role === "user"
                return (
                    <div
                        key={index}
                        className={
                            "max-w-[85%] rounded-2xl px-4 py-2 text-sm leading-relaxed break-words whitespace-pre-wrap " +
                            (mine
                                ? "self-end bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900"
                                : "self-start bg-neutral-100 text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100")
                        }
                    >
                        {message.content || <span className="animate-pulse" aria-label="Writing">●●●</span>}
                    </div>
                )
            })}
        </div>
    )
}
