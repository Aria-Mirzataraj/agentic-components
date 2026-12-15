// The conversation: the welcome before the first message, then the messages, kept scrolled to the newest. Each part of
// an assistant message is drawn by the renderer registered for its type (see parts.tsx).
import type { JSX, ReactNode } from "react"
import { ArrowUpRight } from "lucide-react"
import { Bubble, BubbleContent } from "../components/ui/bubble.tsx"
import { Message, MessageContent } from "../components/ui/message.tsx"
import {
    MessageScroller,
    MessageScrollerButton,
    MessageScrollerContent,
    MessageScrollerItem,
    MessageScrollerProvider,
    MessageScrollerViewport
} from "../components/ui/message-scroller.tsx"
import { textOf } from "../../core/conversation.js"
import type { ChatConfig, Message as ChatMessage, Part } from "../../core/protocol.js"
import { Mark } from "./Header.tsx"
import { defaultRenderers, inlineParts } from "./parts.tsx"
import type { PartRenderers } from "./parts.tsx"
import type { UseChat } from "./useChat.ts"

function Welcome({ config, onPick }: { config: ChatConfig; onPick: (text: string) => void }): JSX.Element {
    const welcome = config.welcome ?? {}
    return (
        <div className="ac-rise m-auto flex w-full max-w-md flex-col items-center px-2 py-8 text-center">
            <Mark logoUrl={config.logoUrl} className="size-14 rounded-2xl bg-(--ac-accent-strong) text-(--ac-on-accent) shadow-lg" />
            <h2 className="mt-5 text-xl font-semibold tracking-tight text-balance">{welcome.title ?? "How can I help?"}</h2>
            {welcome.body !== undefined && <p className="text-muted-foreground mt-2 text-sm leading-relaxed text-pretty">{welcome.body}</p>}
            {welcome.suggestions !== undefined && welcome.suggestions.length > 0 && (
                <div className="mt-6 grid w-full gap-2 sm:grid-cols-2">
                    {welcome.suggestions.map((item) => (
                        <button
                            key={item}
                            type="button"
                            className="group bg-card hover:border-ring hover:bg-accent focus-visible:ring-ring/40 flex items-start justify-between gap-2 rounded-xl border px-3.5 py-3 text-left text-sm leading-snug transition-colors outline-none focus-visible:ring-3"
                            onClick={() => {
                                onPick(item)
                            }}
                        >
                            {item}
                            <ArrowUpRight aria-hidden className="text-muted-foreground group-hover:text-primary size-4 shrink-0 transition-colors" />
                        </button>
                    ))}
                </div>
            )}
        </div>
    )
}

function Typing(): JSX.Element {
    return (
        <div role="status" aria-label="Writing an answer" className="bg-card flex w-fit gap-1 rounded-2xl rounded-tl-md border px-3.5 py-3.5">
            <span className="ac-dot bg-muted-foreground size-1.5 rounded-full" />
            <span className="ac-dot bg-muted-foreground size-1.5 rounded-full" />
            <span className="ac-dot bg-muted-foreground size-1.5 rounded-full" />
        </div>
    )
}

type ReplyProps = {
    message: ChatMessage
    latest: boolean
    chat: UseChat
    config: ChatConfig
    renderers: PartRenderers
}

function Reply({ message, latest, chat, config, renderers }: ReplyProps): JSX.Element {
    // Consecutive inline parts (citations) are gathered into one wrapping row; every other part stands alone.
    const blocks: ReactNode[] = []
    let row: ReactNode[] | null = null
    message.parts.forEach((part, index) => {
        const Renderer = (renderers[part.type] ?? defaultRenderers[part.type]) as (props: { part: Part } & Omit<ReplyProps, "renderers">) => ReactNode
        const node = <Renderer key={index} part={part} message={message} latest={latest} chat={chat} config={config} />
        if (inlineParts.has(part.type)) {
            if (row === null) {
                row = []
                blocks.push(
                    <div key={`row${String(index)}`} className="flex flex-wrap gap-1.5">
                        {row}
                    </div>
                )
            }
            row.push(node)
        } else {
            row = null
            blocks.push(node)
        }
    })
    return (
        <Message>
            <Mark logoUrl={config.logoUrl} className="mt-0.5 size-7 rounded-lg bg-(--ac-accent-strong) text-(--ac-on-accent)" />
            <MessageContent className="min-w-0 gap-2">
                {blocks}
                {message.status === "streaming" && message.parts.length === 0 && <Typing />}
                {message.status === "stopped" && (
                    <p className="text-muted-foreground text-xs">
                        Answer stopped.
                        {latest && (
                            <button type="button" className="text-primary ml-2 underline" onClick={chat.retry}>
                                Ask again
                            </button>
                        )}
                    </p>
                )}
            </MessageContent>
        </Message>
    )
}

type ThreadProps = { chat: UseChat; config: ChatConfig; renderers: PartRenderers }

export function Thread({ chat, config, renderers }: ThreadProps): JSX.Element {
    const { messages, busy } = chat
    const newest = messages.at(-1)
    return (
        <MessageScrollerProvider autoScroll>
            <MessageScroller className="h-0 min-h-0 flex-1">
                <MessageScrollerViewport>
                    <MessageScrollerContent
                        role="log"
                        aria-label="Conversation"
                        aria-busy={busy}
                        className="mx-auto w-full max-w-3xl gap-5 px-3 pt-5 pb-6 sm:px-4"
                    >
                        {messages.length === 0 && <Welcome config={config} onPick={chat.send} />}
                        {messages.map((message) => (
                            <MessageScrollerItem key={message.id} messageId={message.id} className="ac-rise">
                                {message.role === "user" ? (
                                    <Message align="end">
                                        <MessageContent>
                                            <Bubble align="end">
                                                <BubbleContent className="rounded-2xl rounded-br-md px-3.5 py-2 text-[0.925rem] whitespace-pre-wrap">
                                                    {textOf(message)}
                                                </BubbleContent>
                                            </Bubble>
                                        </MessageContent>
                                    </Message>
                                ) : (
                                    <Reply message={message} latest={message === newest && !busy} chat={chat} config={config} renderers={renderers} />
                                )}
                            </MessageScrollerItem>
                        ))}
                    </MessageScrollerContent>
                </MessageScrollerViewport>
                <MessageScrollerButton aria-label="Scroll to the newest message" />
            </MessageScroller>
        </MessageScrollerProvider>
    )
}
