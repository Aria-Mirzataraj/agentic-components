// The Markdown renderer: a parsed document in, a themed, safe document out. It reads no file and fetches nothing: raw
// HTML is shown as text, images are described rather than loaded, and links go nowhere but to headings in the same
// document, unless the host resolves a destination (`resolveLink`, `resolveImage`). Parts are replaceable:
// `codeRenderers` for fenced blocks (a diagram or highlighter slots in here) and `components` for any element.
import { useMemo } from "react"
import type { JSX } from "react"
import { cn } from "cn"
import { Alert, AlertDescription, AlertTitle } from "../components/ui/alert.tsx"
import { defaultCodeRenderers } from "./code.tsx"
import type { CodeRenderers } from "./code.tsx"
import { elementsFor } from "./elements.tsx"
import type { Destinations } from "./elements.tsx"
import { renderTree } from "./render.ts"
import type { Components } from "./render.ts"
import { parseMarkdown } from "./tree.ts"
import type { MarkdownDoc, ParseOptions } from "./tree.ts"

type Source =
    /** Text to read here. Pass `doc` instead when the outline is needed too, so the text is read once. */
    | ({ text: string; doc?: never } & ParseOptions)
    /** A document from `parseMarkdown`. */
    | { doc: MarkdownDoc; text?: never }

export type MarkdownProps = Source &
    Destinations & {
        /** Renderers for fenced blocks by language, over the defaults. */
        codeRenderers?: CodeRenderers
        /** Replacements for any element, over the defaults. */
        components?: Components
        className?: string
    }

export function Markdown(props: MarkdownProps): JSX.Element {
    const { codeRenderers, components, className, resolveLink, resolveImage } = props
    const text = props.text
    const prefix = props.doc ? undefined : (props as ParseOptions).prefix
    const maxLength = props.doc ? undefined : (props as ParseOptions).maxLength
    const given = props.doc
    const doc = useMemo(
        () => given ?? parseMarkdown(text ?? "", { prefix, maxLength }),
        [given, text, prefix, maxLength]
    )
    const body = renderTree(doc.tree, {
        ...elementsFor({ codeRenderers: { ...defaultCodeRenderers, ...codeRenderers }, resolveLink, resolveImage }),
        ...components
    })
    return (
        <article className={cn("text-foreground max-w-none text-base wrap-break-word", className)} data-markdown>
            {body}
            {doc.truncated && (
                <Alert role="status" className="my-6">
                    <AlertTitle>Too long to show whole</AlertTitle>
                    <AlertDescription>
                        The first {doc.truncated.shown.toLocaleString("en-US")} of{" "}
                        {doc.truncated.total.toLocaleString("en-US")} characters are shown.
                    </AlertDescription>
                </Alert>
            )}
        </article>
    )
}
