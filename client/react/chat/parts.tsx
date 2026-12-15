// One component per kind of message part. The thread looks up each part's type in this map, so to change how a part
// looks, or to draw a new kind, pass `renderers={{ notice: MyNotice }}` to <AgenticChat>. The web component has the
// same map (`defaultRenderers` in client/web-component/agentic-chat.js); the two are the same idea in two toolkits.
import type { ComponentType, JSX } from "react"
import { CircleAlert, CircleCheck, FileText, Hourglass, LoaderCircle, OctagonX, RotateCcw, TriangleAlert, Wrench } from "lucide-react"
import { cn } from "cn"
import { Bubble, BubbleContent } from "../components/ui/bubble.tsx"
import { Button } from "../components/ui/button.tsx"
import { Markdown } from "../markdown/index.ts"
import type { Destinations } from "../markdown/index.ts"
import type { ChatConfig, Message, NoticeAction, Part } from "../../core/protocol.js"
import type { UseChat } from "./useChat.ts"

export type PartProps<T extends Part["type"]> = {
    part: Extract<Part, { type: T }>
    message: Message
    /** True for the newest message while no answer is running: only it offers suggestions and retries. */
    latest: boolean
    chat: UseChat
    config: ChatConfig
}

export type PartRenderers = { [T in Part["type"]]?: ComponentType<PartProps<T>> }

/** Links in answers are text, except `https` links to the hosts the config lists, which open in a new tab. */
export function linkResolver(hosts: readonly string[] = []): NonNullable<Destinations["resolveLink"]> {
    return (target) => {
        if (target.kind !== "external" || !URL.canParse(target.url)) return undefined
        const url = new URL(target.url)
        if (url.protocol !== "https:" || !hosts.includes(url.hostname)) return undefined
        return { activate: () => window.open(url, "_blank", "noopener,noreferrer") }
    }
}

function TextPart({ part, message, config }: PartProps<"text">): JSX.Element {
    return (
        <Bubble variant="outline" className="max-w-full">
            <BubbleContent className="rounded-2xl rounded-tl-md px-3.5 py-2.5 shadow-xs">
                <Markdown
                    text={part.text}
                    prefix={message.id}
                    resolveLink={linkResolver(config.linkHosts)}
                    className="text-[0.925rem] leading-relaxed [&>*:first-child]:mt-0 [&>*:last-child]:mb-0"
                />
            </BubbleContent>
        </Bubble>
    )
}

function ReasoningPart({ part, message }: PartProps<"reasoning">): JSX.Element {
    // Open while it is still being written, so the person sees that something is happening.
    const streaming = message.status === "streaming" && message.parts.at(-1) === part
    return (
        <details open={streaming} className="text-muted-foreground text-sm">
            <summary className="w-fit cursor-pointer text-xs font-medium">Reasoning</summary>
            <p className="mt-1.5 border-l-2 pl-3 whitespace-pre-wrap">{part.text}</p>
        </details>
    )
}

const toolStatus = {
    running: { label: "Running…", icon: LoaderCircle, className: "text-muted-foreground [&_svg]:animate-spin" },
    awaiting_approval: { label: "Needs your approval", icon: Hourglass, className: "text-(--ac-warning) font-semibold" },
    done: { label: "Done", icon: CircleCheck, className: "text-(--ac-success)" },
    error: { label: "Failed", icon: CircleAlert, className: "text-(--ac-urgent)" },
    denied: { label: "Declined", icon: OctagonX, className: "text-muted-foreground" }
} as const

const pretty = (value: unknown): string => (typeof value === "string" ? value : JSON.stringify(value, null, 2))

function ToolCallPart({ part, chat }: PartProps<"tool_call">): JSX.Element {
    const status = toolStatus[part.status]
    const waiting = part.status === "awaiting_approval"
    return (
        <div
            className={cn(
                "bg-card w-full max-w-md rounded-xl border px-3 py-2.5 text-sm",
                waiting && "border-(--ac-warning) bg-(--ac-warning-soft)"
            )}
        >
            <div className="flex items-center gap-2">
                <Wrench aria-hidden className="text-muted-foreground size-3.5 shrink-0" />
                <span className="min-w-0 flex-1 truncate font-mono font-semibold">{part.name}</span>
                <span role="status" className={cn("flex items-center gap-1 text-xs", status.className)}>
                    <status.icon aria-hidden className="size-3.5" />
                    {status.label}
                </span>
            </div>
            {waiting && part.approval_reason !== undefined && <p className="mt-1.5">{part.approval_reason}</p>}
            <details className="text-muted-foreground mt-1.5">
                <summary className="w-fit cursor-pointer text-xs font-medium">Details</summary>
                <p className="mt-2 mb-1 text-[0.7rem] font-semibold tracking-wide uppercase">Input</p>
                <pre className="bg-muted max-h-48 overflow-auto rounded-md p-2 font-mono text-xs break-all whitespace-pre-wrap">{pretty(part.input)}</pre>
                {part.output !== undefined && (
                    <>
                        <p className="mt-2 mb-1 text-[0.7rem] font-semibold tracking-wide uppercase">Output</p>
                        <pre className="bg-muted max-h-48 overflow-auto rounded-md p-2 font-mono text-xs break-all whitespace-pre-wrap">
                            {pretty(part.output)}
                        </pre>
                    </>
                )}
            </details>
            {waiting && (
                <div className="mt-2.5 flex gap-2">
                    <Button
                        size="sm"
                        disabled={chat.busy}
                        onClick={() => {
                            chat.approve(part.id, true)
                        }}
                    >
                        Allow
                    </Button>
                    <Button
                        size="sm"
                        variant="outline"
                        disabled={chat.busy}
                        onClick={() => {
                            chat.approve(part.id, false)
                        }}
                    >
                        Decline
                    </Button>
                </div>
            )}
        </div>
    )
}

function CitationPart({ part }: PartProps<"citation">): JSX.Element {
    const body = (
        <>
            <FileText aria-hidden className="size-3 shrink-0" />
            <span className="font-medium">{part.title}</span>
            {part.detail !== undefined && <span className="opacity-70">{part.detail}</span>}
        </>
    )
    const chip = "bg-secondary text-secondary-foreground inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-xs"
    return part.url?.startsWith("https:") ? (
        <a href={part.url} target="_blank" rel="noopener noreferrer" className={cn(chip, "hover:bg-accent")}>
            {body}
        </a>
    ) : (
        <span className={chip}>{body}</span>
    )
}

const levelStyles = {
    info: "[--level:var(--ac-info)] [--level-soft:var(--ac-info-soft)]",
    warning: "[--level:var(--ac-warning)] [--level-soft:var(--ac-warning-soft)]",
    urgent: "[--level:var(--ac-urgent)] [--level-soft:var(--ac-urgent-soft)]"
} as const

/** A notice action may link only to https, tel or mailto addresses. */
const safeHref = (href: string | undefined): string | undefined => (href !== undefined && /^(https:|tel:|mailto:)/i.test(href) ? href : undefined)

function Action({ action }: { action: NoticeAction }): JSX.Element {
    const row = "bg-card flex flex-col rounded-lg border border-(--level)/25 px-3 py-2 text-left"
    const body = (
        <>
            <span className="text-sm font-semibold">{action.label}</span>
            {action.detail !== undefined && <span className="text-muted-foreground text-sm tabular-nums">{action.detail}</span>}
        </>
    )
    const href = safeHref(action.href)
    return href !== undefined ? (
        <a href={href} className={cn(row, "hover:border-(--level)")}>
            {body}
        </a>
    ) : (
        <div className={row}>{body}</div>
    )
}

function NoticePart({ part }: PartProps<"notice">): JSX.Element {
    return (
        <section
            // An urgent notice interrupts a screen reader; the others wait their turn.
            role={part.level === "urgent" ? "alert" : "note"}
            className={cn("ac-rise w-full rounded-xl border border-(--level)/35 bg-(--level-soft) p-3.5", levelStyles[part.level])}
        >
            <div className="flex items-center gap-2 text-(--level)">
                <TriangleAlert aria-hidden className="size-4.5 shrink-0" />
                <h3 className="text-sm font-semibold">{part.title}</h3>
            </div>
            {part.body !== undefined && <p className="mt-1 text-sm leading-relaxed">{part.body}</p>}
            {part.actions !== undefined && part.actions.length > 0 && (
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {part.actions.map((action) => (
                        <Action key={action.label} action={action} />
                    ))}
                </div>
            )}
        </section>
    )
}

function SuggestionsPart({ part, latest, message, chat }: PartProps<"suggestions">): JSX.Element | null {
    if (!latest || message.status !== "done") return null
    return (
        <div className="flex flex-wrap gap-2">
            {part.items.map((item) => (
                <Button
                    key={item}
                    variant="outline"
                    size="sm"
                    className="h-auto rounded-full px-3 py-1.5 text-left whitespace-normal"
                    onClick={() => {
                        chat.send(item)
                    }}
                >
                    {item}
                </Button>
            ))}
        </div>
    )
}

function ErrorPart({ part, latest, chat }: PartProps<"error">): JSX.Element {
    return (
        <div role="alert" className="bg-card flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border px-3 py-2 text-sm">
            <CircleAlert aria-hidden className="size-4 shrink-0 text-(--ac-urgent)" />
            <span className="min-w-0 flex-1">{part.message}</span>
            {latest && (
                <Button variant="outline" size="sm" onClick={chat.retry}>
                    <RotateCcw data-icon="inline-start" />
                    Try again
                </Button>
            )}
        </div>
    )
}

export const defaultRenderers: Required<PartRenderers> = {
    text: TextPart,
    reasoning: ReasoningPart,
    tool_call: ToolCallPart,
    citation: CitationPart,
    notice: NoticePart,
    suggestions: SuggestionsPart,
    error: ErrorPart
}

/** Parts drawn side by side in one wrapping row, rather than one under another. */
export const inlineParts: ReadonlySet<Part["type"]> = new Set(["citation"])
