// The Markdown syntax tree, as the renderer and the outline both read it. One pipeline and one heading plugin, so the
// ids the renderer sets and the ids the outline links to come from the same code. Pure: text in, data out.
import type { Element, Nodes, Root } from "hast"
import remarkGfm from "remark-gfm"
import remarkParse from "remark-parse"
import remarkRehype from "remark-rehype"
import { unified } from "unified"
import { createSlugger } from "./slug.ts"

export type OutlineItem = {
    /** 1 for `#`, up to 6. */
    level: 1 | 2 | 3 | 4 | 5 | 6
    /** The heading's text with the markup removed. */
    text: string
    /** The id the renderer gives the heading element. */
    id: string
}

export type HeadingIdOptions = {
    /** Put before every id, to keep two documents on one page apart. */
    prefix?: string | undefined
    /** Called with each heading, in document order. */
    onHeading?: ((item: OutlineItem) => void) | undefined
}

/** The text a node shows: its text and inline code, with the markup around them gone. */
export function textOf(node: Nodes): string {
    if (node.type === "text" || node.type === "raw") return node.value
    if ("children" in node) return node.children.map(textOf).join("")
    return ""
}

const HEADING = /^h([1-6])$/

function levelOf(node: Element): OutlineItem["level"] | null {
    const level = HEADING.exec(node.tagName)?.[1]
    return level === undefined ? null : (Number(level) as OutlineItem["level"])
}

/** Raw HTML is never passed on as markup: it becomes visible text in a `code` element. */
function defuse(node: Root | Element): void {
    node.children = node.children.map((child) => {
        if (child.type === "raw")
            return {
                type: "element",
                tagName: "code",
                properties: { className: ["raw-html"] },
                children: [{ type: "text", value: child.value }]
            }
        if (child.type === "element") defuse(child)
        return child
    })
}

function numberHeadings(node: Root | Element, slug: ReturnType<typeof createSlugger>, o: HeadingIdOptions): void {
    for (const child of node.children) {
        if (child.type !== "element") continue
        const level = levelOf(child)
        // A heading that already has an id is one the Markdown processor made (the footnotes label): left alone.
        if (level !== null && child.properties["id"] === undefined) {
            const text = textOf(child)
            const id = slug(text)
            child.properties["id"] = id
            o.onHeading?.({ level, text, id })
        }
        numberHeadings(child, slug, o)
    }
}

/** Gives every heading its id and turns raw HTML into visible text, in place. */
export function prepareTree(tree: Root, options: HeadingIdOptions = {}): void {
    defuse(tree)
    numberHeadings(tree, createSlugger(options.prefix), options)
}

/** The plugins that turn Markdown into the tree both the renderer and the outline read. */
export const remarkPlugins = [remarkGfm]
export const remarkRehypeOptions = { allowDangerousHtml: true }

/** A document too long to show whole is cut at a line end, and says how much it showed. */
export const DEFAULT_MAX_LENGTH = 500_000

export type ParseOptions = {
    /** Put before every heading id, to keep two documents on one page apart. */
    prefix?: string | undefined
    /** The most characters to read; the rest is left out and reported in `truncated`. */
    maxLength?: number | undefined
}

/** A parsed document: the tree the renderer draws, its outline, and whether the text was cut. Pure data. */
export type MarkdownDoc = {
    tree: Root
    outline: OutlineItem[]
    truncated: { shown: number; total: number } | null
}

const processor = unified().use(remarkParse).use(remarkPlugins).use(remarkRehype, remarkRehypeOptions).freeze()

/** Reads Markdown once. The renderer and the outline are both made from the result, so nothing is parsed twice. */
export function parseMarkdown(text: string, options: ParseOptions = {}): MarkdownDoc {
    const max = options.maxLength ?? DEFAULT_MAX_LENGTH
    let source = text
    let truncated: MarkdownDoc["truncated"] = null
    if (text.length > max) {
        const cut = text.lastIndexOf("\n", max)
        source = text.slice(0, cut > 0 ? cut : max)
        truncated = { shown: source.length, total: text.length }
    }
    const outline: OutlineItem[] = []
    const tree = processor.runSync(processor.parse(source))
    prepareTree(tree, { prefix: options.prefix, onHeading: (item) => outline.push(item) })
    return { tree, outline, truncated }
}

/** The outline of a document: its headings, in order, with the ids the renderer gives them. */
export function outlineOf(markdown: string, prefix?: string): OutlineItem[] {
    return parseMarkdown(markdown, { prefix }).outline
}
