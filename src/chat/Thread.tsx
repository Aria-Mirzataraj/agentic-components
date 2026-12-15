// The conversation: the welcome before the first question, then the messages, kept scrolled to the newest.
import type { JSX } from "react"
import { ArrowUpRight, CircleAlert, FileText, RotateCcw } from "lucide-react"
import { Bubble, BubbleContent } from "../components/ui/bubble.tsx"
import { Button } from "../components/ui/button.tsx"
import { Message, MessageContent } from "../components/ui/message.tsx"
import {
    MessageScroller,
    MessageScrollerButton,
    MessageScrollerContent,
    MessageScrollerItem,
    MessageScrollerProvider,
    MessageScrollerViewport
} from "../components/ui/message-scroller.tsx"
import { Markdown } from "../markdown/index.ts"
import type { Destinations } from "../markdown/index.ts"
import { ProviderMark } from "./Header.tsx"
import type { ChatConfig, ChatMessage, Source } from "./types.ts"
import { UrgentCard } from "./UrgentCard.tsx"

/** Links in answers are text, except `https` links to the hosts the provider listed, which open in a new tab. */
export function linkResolver(hosts: readonly string[] = []): NonNullable<Destinations["resolveLink"]> {
    return (target) => {
        if (target.kind !== "external" || !URL.canParse(target.url)) return undefined
        const url = new URL(target.url)
        if (url.protocol !== "https:" || !hosts.includes(url.hostname)) return undefined
        return { activate: () => window.open(url, "_blank", "noopener,noreferrer") }
    }
}

function Suggestions({ items, onPick }: { items: readonly string[]; onPick: (text: string) => void }): JSX.Element {
    return (
        <div className="flex flex-wrap gap-2">
            {items.map((item) => (
                <Button
                    key={item}
                    variant="outline"
                    size="sm"
                    className="h-auto rounded-full px-3 py-1.5 text-left whitespace-normal"
                    onClick={() => {
                        onPick(item)
                    }}
                >
                    {item}
                </Button>
            ))}
        </div>
    )
}

function Welcome({ config, onPick }: { config: ChatConfig; onPick: (text: string) => void }): JSX.Element {
    const { welcome, provider } = config
    return (
        <div className="cc-rise m-auto flex w-full max-w-md flex-col items-center px-2 py-8 text-center">
            <ProviderMark provider={provider} className="cc-sheen size-14 rounded-2xl text-white shadow-lg shadow-(color:--cc-sheen)/25" />
            <h2 className="mt-5 text-xl font-semibold tracking-tight text-balance">{welcome.title}</h2>
            <p className="text-muted-foreground mt-2 text-sm leading-relaxed text-pretty">{welcome.body}</p>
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

function Sources({ sources }: { sources: readonly Source[] }): JSX.Element {
    return (
        <ul aria-label="Based on" className="flex flex-wrap gap-1.5">
            {sources.map((source) => (
                <li
                    key={`${source.title}|${source.detail ?? ""}`}
                    className="bg-secondary text-secondary-foreground flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs"
                >
                    <FileText aria-hidden className="size-3 shrink-0" />
                    <span className="font-medium">{source.title}</span>
                    {source.detail !== undefined && <span className="opacity-70">{source.detail}</span>}
                </li>
            ))}
        </ul>
    )
}

function Typing(): JSX.Element {
    return (
        <div role="status" aria-label="Writing an answer" className="bg-card flex w-fit gap-1 rounded-2xl rounded-tl-md border px-3.5 py-3.5">
            <span className="cc-dot bg-muted-foreground size-1.5 rounded-full" />
            <span className="cc-dot bg-muted-foreground size-1.5 rounded-full" />
            <span className="cc-dot bg-muted-foreground size-1.5 rounded-full" />
        </div>
    )
}

type ReplyProps = {
    message: ChatMessage
    config: ChatConfig
    /** Set on the newest reply only: older ones cannot be retried or followed up. */
    latest: { onPick: (text: string) => void; onRetry: () => void } | undefined
}

function Reply({ message, config, latest }: ReplyProps): JSX.Element {
    const streaming = message.status === "streaming"
    return (
        <Message>
            <ProviderMark provider={config.provider} className="cc-sheen mt-0.5 size-7 rounded-lg text-white" />
            <MessageContent className="gap-2">
                {message.urgent && <UrgentCard urgent={config.urgent} />}
                {message.text !== "" && (
                    <Bubble variant="outline" className="max-w-full">
                        <BubbleContent className="rounded-2xl rounded-tl-md px-3.5 py-2.5 shadow-xs">
                            <Markdown
                                text={message.text}
                                prefix={message.id}
                                resolveLink={linkResolver(config.linkHosts)}
                                className="text-[0.925rem] leading-relaxed [&>*:first-child]:mt-0 [&>*:last-child]:mb-0"
                            />
                        </BubbleContent>
                    </Bubble>
                )}
                {streaming && message.text === "" && <Typing />}
                {message.sources.length > 0 && <Sources sources={message.sources} />}
                {message.status === "stopped" && <p className="text-muted-foreground text-xs">Answer stopped.</p>}
                {message.status === "error" && (
                    <div role="alert" className="bg-card flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border px-3 py-2 text-sm">
                        <CircleAlert aria-hidden className="text-destructive size-4 shrink-0" />
                        <span className="min-w-0 flex-1">That answer could not be loaded.</span>
                        {latest && (
                            <Button variant="outline" size="sm" onClick={latest.onRetry}>
                                <RotateCcw data-icon="inline-start" />
                                Try again
                            </Button>
                        )}
                    </div>
                )}
                {latest && message.status === "stopped" && (
                    <Button variant="outline" size="sm" className="w-fit" onClick={latest.onRetry}>
                        <RotateCcw data-icon="inline-start" />
                        Ask again
                    </Button>
                )}
                {latest && message.status === "done" && message.suggestions.length > 0 && (
                    <Suggestions items={message.suggestions} onPick={latest.onPick} />
                )}
            </MessageContent>
        </Message>
    )
}

type ThreadProps = {
    config: ChatConfig
    messages: readonly ChatMessage[]
    busy: boolean
    onPick: (text: string) => void
    onRetry: () => void
}

export function Thread({ config, messages, busy, onPick, onRetry }: ThreadProps): JSX.Element {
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
                        {messages.length === 0 && <Welcome config={config} onPick={onPick} />}
                        {messages.map((message) => (
                            <MessageScrollerItem key={message.id} messageId={message.id} className="cc-rise">
                                {message.role === "user" ? (
                                    <Message align="end">
                                        <MessageContent>
                                            <Bubble align="end">
                                                <BubbleContent className="rounded-2xl rounded-br-md px-3.5 py-2 text-[0.925rem] whitespace-pre-wrap">
                                                    {message.text}
                                                </BubbleContent>
                                            </Bubble>
                                        </MessageContent>
                                    </Message>
                                ) : (
                                    <Reply
                                        message={message}
                                        config={config}
                                        latest={message === newest && !busy ? { onPick, onRetry } : undefined}
                                    />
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
