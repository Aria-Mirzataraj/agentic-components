// A small, safe Markdown renderer with no dependencies, in two steps:
//
//   1. parseMarkdown(text) turns text into a tree of plain objects. It is pure, so it is tested without a browser.
//   2. renderMarkdown(tree) builds DOM nodes from the tree with createElement and text nodes.
//
// Model output is untrusted text, so step 2 never uses innerHTML: an answer that contains <script> or <img onerror>
// shows those characters as text and cannot run anything. Links are followed only when they are https and point to a
// host the page allows; any other link is shown as its text. Images are not loaded at all.
//
// It covers what models write in practice: paragraphs, headings, lists (nested by indentation), quotes, code blocks,
// tables, rules, and inline code, bold, italic, strikethrough and links. It is not a full CommonMark parser; for
// that, the React components use unified/remark.

/**
 * @typedef {{ type: "text"; value: string }} TextNode
 * @typedef {{ type: "link"; href: string; children: MdNode[] }} LinkNode
 * @typedef {{ type: "element"; tag: string; children: MdNode[]; align?: string; lang?: string }} ElementNode
 * @typedef {TextNode | LinkNode | ElementNode} MdNode
 */

/** @returns {ElementNode} */
const el = (/** @type {string} */ tag, /** @type {MdNode[]} */ children = []) => ({ type: "element", tag, children })
/** @returns {TextNode} */
const text = (/** @type {string} */ value) => ({ type: "text", value })

// ---------------------------------------------------------------------------------------------------------- inline

/** Inline syntax, tried in order at each position: code first, since nothing inside backticks is formatted. */
const INLINE = [
    { re: /^`([^`]+)`/, make: (/** @type {string[]} */ m) => el("code", [text(m[1] ?? "")]) },
    { re: /^\[([^\]]+)\]\(([^)\s]+)\)/, make: (/** @type {string[]} */ m) => /** @type {MdNode} */ ({ type: "link", href: m[2] ?? "", children: parseInline(m[1] ?? "") }) },
    { re: /^(\*\*|__)(?=\S)([\s\S]*?\S)\1/, make: (/** @type {string[]} */ m) => el("strong", parseInline(m[2] ?? "")) },
    { re: /^~~(?=\S)([\s\S]*?\S)~~/, make: (/** @type {string[]} */ m) => el("del", parseInline(m[1] ?? "")) },
    { re: /^(\*|_)(?=\S)([\s\S]*?\S)\1(?![\w*])/, make: (/** @type {string[]} */ m) => el("em", parseInline(m[2] ?? "")) }
]

/**
 * @param {string} source
 * @returns {MdNode[]}
 */
export function parseInline(source) {
    /** @type {MdNode[]} */
    const out = []
    let plain = ""
    let i = 0
    while (i < source.length) {
        const rest = source.slice(i)
        // A backslash makes the next punctuation character literal: \* is a star, not emphasis.
        if (rest[0] === "\\" && /^[\\`*_~[\]()#>-]/.test(rest.slice(1))) {
            plain += rest[1]
            i += 2
            continue
        }
        const match = INLINE.map((rule) => ({ rule, m: rule.re.exec(rest) })).find((x) => x.m !== null)
        // A single "_" inside a word (snake_case) is not emphasis.
        const midWord = rest[0] === "_" && /\w/.test(source[i - 1] ?? "")
        if (match?.m && !midWord) {
            if (plain !== "") out.push(text(plain))
            plain = ""
            out.push(match.rule.make([...match.m]))
            i += match.m[0].length
        } else {
            plain += rest[0]
            i += 1
        }
    }
    if (plain !== "") out.push(text(plain))
    return out
}

// ----------------------------------------------------------------------------------------------------------- block

const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([\w+-]*)/
const HEADING = /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/
const RULE = /^ {0,3}([-*_])(\s*\1){2,}\s*$/
const QUOTE = /^ {0,3}>\s?/
const ITEM = /^( *)([-*+]|\d{1,9}[.)])\s+(.*)$/
const TABLE_DIVIDER = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/

/** A table row's cells, without the outer pipes. */
const cells = (/** @type {string} */ line) =>
    line
        .trim()
        .replace(/^\|/, "")
        .replace(/\|$/, "")
        .split("|")
        .map((cell) => cell.trim())

/** True for a line that starts a block other than a paragraph, so a paragraph stops before it. */
const startsBlock = (/** @type {string} */ line) => FENCE.test(line) || HEADING.test(line) || RULE.test(line) || QUOTE.test(line) || ITEM.test(line)

/**
 * @param {string[]} lines
 * @returns {ElementNode[]}
 */
function parseBlocks(lines) {
    /** @type {ElementNode[]} */
    const blocks = []
    let i = 0
    while (i < lines.length) {
        const line = lines[i] ?? ""
        if (line.trim() === "") {
            i += 1
            continue
        }

        const fence = FENCE.exec(line)
        if (fence) {
            const close = new RegExp(`^ {0,3}${fence[1]?.[0] === "~" ? "~" : "`"}{${fence[1]?.length ?? 3},}\\s*$`)
            const body = []
            i += 1
            while (i < lines.length && !close.test(lines[i] ?? "")) body.push(lines[i++])
            i += 1
            const code = el("code", [text(body.join("\n"))])
            if (fence[2]) code.lang = fence[2] // the language, kept for a highlighter to use
            blocks.push(el("pre", [code]))
            continue
        }

        const heading = HEADING.exec(line)
        if (heading) {
            blocks.push(el(`h${heading[1]?.length ?? 1}`, parseInline(heading[2] ?? "")))
            i += 1
            continue
        }

        if (RULE.test(line)) {
            blocks.push(el("hr"))
            i += 1
            continue
        }

        if (QUOTE.test(line)) {
            const body = []
            while (i < lines.length && QUOTE.test(lines[i] ?? "")) body.push((lines[i++] ?? "").replace(QUOTE, ""))
            blocks.push(el("blockquote", parseBlocks(body)))
            continue
        }

        const item = ITEM.exec(line)
        if (item) {
            const indent = item[1]?.length ?? 0
            const ordered = /\d/.test(item[2] ?? "")
            const list = el(ordered ? "ol" : "ul")
            while (i < lines.length) {
                const current = ITEM.exec(lines[i] ?? "")
                if (!current || (current[1]?.length ?? 0) !== indent || /\d/.test(current[2] ?? "") !== ordered) break
                // An item is its first line plus the lines indented under it, which can hold a nested list.
                const body = [current[3] ?? ""]
                i += 1
                while (i < lines.length) {
                    const next = lines[i] ?? ""
                    const deeper = next.length - next.trimStart().length > indent
                    if (next.trim() === "" ? !(lines[i + 1] ?? "").startsWith(" ".repeat(indent + 1)) : !deeper) break
                    body.push(next.slice(Math.min(indent + 2, next.length - next.trimStart().length)))
                    i += 1
                }
                const inner = parseBlocks(body)
                // A one-paragraph item is shown without the paragraph's spacing.
                const children = inner.length > 0 && inner[0]?.tag === "p" ? [...(inner[0]?.children ?? []), ...inner.slice(1)] : inner
                list.children.push(el("li", children))
            }
            blocks.push(list)
            continue
        }

        if (line.includes("|") && TABLE_DIVIDER.test(lines[i + 1] ?? "")) {
            const aligns = cells(lines[i + 1] ?? "").map((c) => (c.endsWith(":") ? (c.startsWith(":") ? "center" : "right") : "left"))
            const row = (/** @type {string} */ source, /** @type {string} */ tag) =>
                el(
                    "tr",
                    cells(source).map((cell, n) => ({ ...el(tag, parseInline(cell)), align: aligns[n] ?? "left" }))
                )
            const head = el("thead", [row(line, "th")])
            const body = el("tbody")
            i += 2
            while (i < lines.length && (lines[i] ?? "").includes("|") && (lines[i] ?? "").trim() !== "") body.children.push(row(lines[i++] ?? "", "td"))
            blocks.push(el("table", [head, body]))
            continue
        }

        const paragraph = [line.trim()]
        i += 1
        while (i < lines.length && (lines[i] ?? "").trim() !== "" && !startsBlock(lines[i] ?? "")) paragraph.push((lines[i++] ?? "").trim())
        blocks.push(el("p", parseInline(paragraph.join("\n"))))
    }
    return blocks
}

/**
 * @param {string} source
 * @returns {ElementNode[]}
 */
export function parseMarkdown(source) {
    return parseBlocks(source.replace(/\t/g, "    ").split(/\r?\n/))
}

// ----------------------------------------------------------------------------------------------------------- DOM

/**
 * True when a link may be followed: https, to one of the allowed hosts.
 *
 * @param {string} href
 * @param {readonly string[]} hosts
 */
export function allowedLink(href, hosts) {
    if (!URL.canParse(href)) return false
    const url = new URL(href)
    return url.protocol === "https:" && hosts.includes(url.hostname)
}

/**
 * @param {MdNode} node
 * @param {readonly string[]} hosts
 * @returns {Node}
 */
function toDom(node, hosts) {
    if (node.type === "text") {
        // Line breaks inside a paragraph are kept, as people writing chat messages expect.
        const parts = node.value.split("\n")
        if (parts.length === 1) return document.createTextNode(node.value)
        const fragment = document.createDocumentFragment()
        parts.forEach((part, n) => {
            if (n > 0) fragment.append(document.createElement("br"))
            fragment.append(part)
        })
        return fragment
    }
    if (node.type === "link") {
        const children = node.children.map((child) => toDom(child, hosts))
        if (!allowedLink(node.href, hosts)) {
            const span = document.createElement("span")
            span.append(...children)
            return span
        }
        const a = document.createElement("a")
        a.href = node.href
        a.target = "_blank"
        a.rel = "noopener noreferrer"
        a.append(...children)
        return a
    }
    const element = document.createElement(node.tag)
    if (node.align && (node.tag === "td" || node.tag === "th")) element.style.textAlign = node.align
    if (node.lang) element.dataset.language = node.lang
    element.append(...node.children.map((child) => toDom(child, hosts)))
    // A wide table scrolls sideways in its own box instead of widening the chat.
    if (node.tag === "table") {
        const wrapper = document.createElement("div")
        wrapper.className = "ac-table"
        wrapper.append(element)
        return wrapper
    }
    return element
}

/**
 * Markdown text as DOM nodes, ready to append.
 *
 * @param {string} source
 * @param {{ linkHosts?: readonly string[] }} [options]
 * @returns {DocumentFragment}
 */
export function renderMarkdown(source, { linkHosts = [] } = {}) {
    const fragment = document.createDocumentFragment()
    for (const block of parseMarkdown(source)) fragment.append(toDom(block, linkHosts))
    return fragment
}
