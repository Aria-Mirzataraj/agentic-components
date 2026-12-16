import { useState } from "react"
import { Composer } from "./Composer"
import type { Message, Reply } from "./message"
import { MessageList } from "./MessageList"

/**
 * A complete chat: the conversation on top, the message box below, and the wiring between them.
 *
 * Input:  reply             the function that produces the AI's answer (see message.ts)
 *         initialMessages   the conversation to start with, for example a system prompt or a saved chat
 *         placeholder       the grey text in the empty message box
 * Output: onChange(messages)   called each time the AI finishes an answer, with the whole conversation
 *
 * What happens when the person presses Send:
 *   1. their message is added to the conversation
 *   2. reply(conversation) is called
 *   3. the answer is added as an assistant message, growing piece by piece if reply streams it
 *   4. onChange(conversation) is called
 */
export function Chat({
    reply,
    initialMessages = [],
    onChange,
    placeholder,
    className = ""
}: {
    reply: Reply
    initialMessages?: Message[]
    onChange?: (messages: Message[]) => void
    placeholder?: string
    className?: string
}) {
    const [messages, setMessages] = useState(initialMessages)
    const [waiting, setWaiting] = useState(false)
    const [error, setError] = useState("")

    /** Asks the AI to answer `conversation`, showing the answer as it arrives. */
    async function ask(conversation: Message[]) {
        const withAnswer = (content: string): Message[] => [...conversation, { role: "assistant", content }]
        setMessages(withAnswer("")) // an empty answer shows as "still writing"
        setWaiting(true)
        setError("")
        try {
            const answer = reply(conversation)
            let content = ""
            if (Symbol.asyncIterator in answer) {
                for await (const piece of answer) {
                    content += piece
                    setMessages(withAnswer(content))
                }
            } else {
                content = await answer
            }
            setMessages(withAnswer(content))
            onChange?.(withAnswer(content))
        } catch (problem) {
            setMessages(conversation) // drop the unfinished answer; the person's message stays
            setError(problem instanceof Error ? problem.message : String(problem))
        } finally {
            setWaiting(false)
        }
    }

    return (
        <div className={`flex flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900 ${className}`}>
            <MessageList messages={messages} className="flex-1" />
            {error && (
                <p role="alert" className="flex items-center justify-between gap-3 bg-red-50 px-4 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
                    {error}
                    <button type="button" onClick={() => ask(messages)} className="shrink-0 font-medium underline">
                        Try again
                    </button>
                </p>
            )}
            <Composer
                onSend={(message) => ask([...messages, message])}
                disabled={waiting}
                placeholder={placeholder}
                className="border-t border-neutral-200 dark:border-neutral-800"
            />
        </div>
    )
}
