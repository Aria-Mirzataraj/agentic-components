// Fenced code blocks. A block is drawn by the renderer registered for its language, else by the plain one, so a diagram
// or a syntax highlighter can take over a language later without touching the Markdown component.
import type { JSX, ReactNode } from "react"

export type CodeBlockProps = {
    /** The block's text, exactly as written. */
    code: string
    /** The info string's first word (`ts`, `mermaid`), or "" when the fence names none. */
    language: string
}

export type CodeRenderer = (props: CodeBlockProps) => ReactNode
export type CodeRenderers = Record<string, CodeRenderer>

/** Whitespace kept, long lines scrolled, reachable by keyboard. */
export function PlainCode({ code, language }: CodeBlockProps): JSX.Element {
    return (
        <pre
            tabIndex={0}
            aria-label={language === "" ? "Code" : `Code, ${language}`}
            className="bg-muted text-foreground my-4 overflow-x-auto rounded-md border p-3 font-mono text-[0.85em] leading-relaxed"
        >
            <code data-language={language === "" ? undefined : language}>{code}</code>
        </pre>
    )
}

/** A diagram language this renderer does not draw: its source, under a label that says so. */
export function SourceOnly({ code, language, label }: CodeBlockProps & { label: string }): JSX.Element {
    return (
        <figure className="my-4" data-source-only={language}>
            <figcaption className="text-muted-foreground mb-1 text-xs">{label}</figcaption>
            <PlainCode code={code} language={language} />
        </figure>
    )
}

/** What the renderer draws by default. Mermaid is shown as source until a diagram renderer is registered for it. */
export const defaultCodeRenderers: CodeRenderers = {
    mermaid: (props) => <SourceOnly {...props} label="Mermaid diagram (source shown, not rendered)" />
}

export function renderCode(renderers: CodeRenderers, props: CodeBlockProps): ReactNode {
    const render = Object.hasOwn(renderers, props.language) ? renderers[props.language] : undefined
    return render ? render(props) : <PlainCode {...props} />
}
