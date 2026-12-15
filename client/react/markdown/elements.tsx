// How each Markdown element looks and what it is allowed to do. Safety lives here: no `img` unless the host vouches for
// the address, no `a` that is not an in-document anchor, and checkboxes that cannot be changed. Built from the shared
// components (Badge, Button, Separator) and the theme's tokens, so light and dark follow the window.
import { ImageOff } from "lucide-react"
import type { ElementContent } from "hast"
import type { ComponentProps, ElementType, JSX } from "react"
import { cn } from "cn"
import { Badge } from "../components/ui/badge.tsx"
import { Button } from "../components/ui/button.tsx"
import { Separator } from "../components/ui/separator.tsx"
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "../components/ui/table.tsx"
import { followAnchor } from "./anchors.ts"
import { renderCode } from "./code.tsx"
import type { CodeRenderers } from "./code.tsx"
import type { Components } from "./render.ts"
import { textOf } from "./tree.ts"
import { classifyUrl } from "./url.ts"
import type { LinkTarget } from "./url.ts"

type Level = 1 | 2 | 3 | 4 | 5 | 6

/** What a host does when a reader follows a link it chose to handle. */
export type LinkAction = { activate: () => void }

/**
 * The host's say over destinations. A link is only text unless `resolveLink` returns an action for it, which turns it
 * into a button that runs that action: the host decides what a path or address means and whether it is allowed, so the
 * kernel's checks stay with the host. It is never asked about an unsafe destination. An image is only a description
 * unless `resolveImage` returns an address the host vouches for (an attached file's, say).
 */
export type Destinations = {
    resolveLink?: ((target: Exclude<LinkTarget, { kind: "anchor" | "unsafe" }>) => LinkAction | undefined) | undefined
    resolveImage?: ((src: string, alt: string) => string | undefined) | undefined
}

/** react-markdown's habit, kept: the syntax node comes with the props but is not an attribute and must not reach the DOM. */
function clean<P extends { node?: unknown }>(props: P): Omit<P, "node"> {
    const rest = { ...props }
    delete rest.node
    return rest
}

/** An element with its own classes added to whatever the document gave it. */
function styled<T extends "p" | "li" | "blockquote" | "ul" | "ol" | "code">(
    Tag: T,
    base: string
): (props: ComponentProps<T> & { node?: unknown }) => JSX.Element {
    return function Styled(props) {
        const El: ElementType = Tag
        const { className, ...rest } = clean(props) as { className?: string }
        return <El {...rest} className={cn(base, className)} />
    }
}

const HEADING_STYLES: Record<Level, string> = {
    1: "mt-8 mb-4 border-b pb-2 text-3xl font-semibold tracking-tight",
    2: "mt-8 mb-3 border-b pb-1.5 text-2xl font-semibold tracking-tight",
    3: "mt-6 mb-2 text-xl font-semibold",
    4: "mt-5 mb-2 text-lg font-semibold",
    5: "mt-4 mb-1 text-base font-semibold",
    6: "text-muted-foreground mt-4 mb-1 text-sm font-semibold"
}

function heading(level: Level): (props: ComponentProps<"h1"> & { node?: unknown }) => JSX.Element {
    const Tag = `h${level}` as "h1"
    return function Heading({ className, ...props }) {
        return <Tag {...clean(props)} className={cn("scroll-mt-4", HEADING_STYLES[level], className)} />
    }
}

/** The destination, shown beside a link that goes nowhere. */
function Destination({ url, blocked }: { url: string; blocked: boolean }): JSX.Element {
    return (
        <Badge
            variant={blocked ? "destructive" : "secondary"}
            className="ml-1 h-auto font-mono font-normal break-all whitespace-normal"
        >
            {blocked ? `blocked: ${url}` : url}
        </Badge>
    )
}

function linkFor({ resolveLink }: Destinations): (props: ComponentProps<"a">) => JSX.Element {
    return function Link({ href = "", children }) {
        const target = classifyUrl(href)
        if (target.kind === "anchor")
            return (
                <a
                    href={`#${target.id}`}
                    onClick={(e) => {
                        followAnchor(e, target.id)
                    }}
                    className="text-primary underline underline-offset-2"
                >
                    {children}
                </a>
            )
        const action = target.kind === "unsafe" ? undefined : resolveLink?.(target)
        if (action)
            return (
                <Button
                    variant="link"
                    type="button"
                    title={target.url}
                    onClick={action.activate}
                    className="h-auto p-0 align-baseline text-base"
                >
                    {children}
                </Button>
            )
        return (
            <span data-link={target.kind} className="underline decoration-dotted underline-offset-2">
                {children}
                <Destination url={target.url} blocked={target.kind === "unsafe"} />
            </span>
        )
    }
}

function imageFor({ resolveImage }: Destinations): (props: ComponentProps<"img">) => JSX.Element {
    return function Image({ src, alt }) {
        const label = typeof alt === "string" && alt !== "" ? alt : "no description"
        const vouched = typeof src === "string" ? resolveImage?.(src, typeof alt === "string" ? alt : "") : undefined
        if (vouched !== undefined) return <img src={vouched} alt={label} loading="lazy" className="max-w-full" />
        return (
            <Badge
                variant="outline"
                role="img"
                aria-label={`Image not loaded: ${label}`}
                className="h-auto max-w-full gap-1.5 font-normal whitespace-normal"
            >
                <ImageOff aria-hidden />
                <span>{label}</span>
                {typeof src === "string" && <span className="font-mono break-all">({src})</span>}
            </Badge>
        )
    }
}

const LIST = "my-3 pl-6 [&.contains-task-list]:list-none [&.contains-task-list]:pl-0"

export type ElementOptions = Destinations & { codeRenderers: CodeRenderers }

/** The element map the renderer draws with. `codeRenderers` decides how fenced blocks are drawn. */
export function elementsFor({ codeRenderers, ...destinations }: ElementOptions): Components {
    return {
        h1: heading(1),
        h2: heading(2),
        h3: heading(3),
        h4: heading(4),
        h5: heading(5),
        h6: heading(6),
        p: styled("p", "my-3 leading-7"),
        a: linkFor(destinations),
        img: imageFor(destinations),
        ul: styled("ul", `${LIST} list-disc`),
        ol: styled("ol", `${LIST} list-decimal`),
        li: styled("li", "my-1"),
        blockquote: styled("blockquote", "text-muted-foreground my-4 border-l-4 pl-4"),
        hr: () => <Separator className="my-6" />,
        // A task box shows the state and cannot change it.
        input: ({ checked, ...props }) => (
            <input
                {...clean(props)}
                type="checkbox"
                checked={checked === true}
                disabled
                readOnly
                tabIndex={-1}
                className="mr-2"
            />
        ),
        // The shared table parts give the cells and rows their look. The scroller stays here, so it can take focus.
        table: (props) => (
            <div className="my-4 overflow-x-auto" tabIndex={0} role="region" aria-label="Table">
                <table {...clean(props)} data-slot="table" className="w-full caption-bottom text-sm" />
            </div>
        ),
        thead: (props) => <TableHeader {...clean(props)} />,
        tbody: (props) => <TableBody {...clean(props)} />,
        tr: (props) => <TableRow {...clean(props)} />,
        th: (props) => <TableHead {...clean(props)} />,
        td: (props) => <TableCell {...clean(props)} />,
        // A fenced block is `pre > code`; the block is drawn from its text and language, the `pre` itself is dropped.
        pre: ({ node }) => {
            const code = node?.children.find((c: ElementContent) => c.type === "element" && c.tagName === "code")
            if (code?.type !== "element") return <></>
            const classes = code.properties["className"]
            const language =
                (Array.isArray(classes) ? classes : [])
                    .map(String)
                    .find((c) => c.startsWith("language-"))
                    ?.slice("language-".length) ?? ""
            return <>{renderCode(codeRenderers, { code: textOf(code).replace(/\n$/, ""), language })}</>
        },
        code: styled("code", "bg-muted rounded px-1 py-0.5 font-mono text-[0.85em]")
    }
}
