// The parser is pure, so its rules are checked here without a browser. The DOM step is checked in the browser demo.
import { describe, expect, it } from "vitest"
import { allowedLink, parseInline, parseMarkdown } from "./markdown.js"

/** A compact view of a tree: tags and text only. */
const show = (nodes) =>
    nodes.map((n) => (n.type === "text" ? n.value : n.type === "link" ? { a: n.href, c: show(n.children) } : { [n.tag]: show(n.children) }))

describe("parseInline", () => {
    it("reads code, bold, italic, strikethrough and links", () => {
        expect(show(parseInline("a `b*c*` **d** _e_ ~~f~~ [g](https://x.org)"))).toEqual([
            "a ",
            { code: ["b*c*"] },
            " ",
            { strong: ["d"] },
            " ",
            { em: ["e"] },
            " ",
            { del: ["f"] },
            " ",
            { a: "https://x.org", c: ["g"] }
        ])
    })

    it("leaves snake_case and escaped stars alone", () => {
        expect(show(parseInline("snake_case_name and \\*not italic\\*"))).toEqual(["snake_case_name and *not italic*"])
    })

    it("treats HTML as text", () => {
        expect(show(parseInline("<img src=x onerror=alert(1)>"))).toEqual(["<img src=x onerror=alert(1)>"])
    })
})

describe("parseMarkdown", () => {
    it("reads headings, paragraphs and rules", () => {
        expect(show(parseMarkdown("# Title\n\nOne\ntwo\n\n---"))).toEqual([{ h1: ["Title"] }, { p: ["One\ntwo"] }, { hr: [] }])
    })

    it("reads nested lists", () => {
        expect(show(parseMarkdown("- a\n  - b\n- c\n\n1. one\n2. two"))).toEqual([
            { ul: [{ li: ["a", { ul: [{ li: ["b"] }] }] }, { li: ["c"] }] },
            { ol: [{ li: ["one"] }, { li: ["two"] }] }
        ])
    })

    it("keeps code blocks verbatim, with their language", () => {
        const [pre] = parseMarkdown("```js\nconst a = **1**\n```")
        expect(show([pre])).toEqual([{ pre: [{ code: ["const a = **1**"] }] }])
        expect(pre.children[0].lang).toBe("js")
    })

    it("reads quotes and tables", () => {
        expect(show(parseMarkdown("> quoted\n\n| A | B |\n|---|--:|\n| 1 | 2 |"))).toEqual([
            { blockquote: [{ p: ["quoted"] }] },
            { table: [{ thead: [{ tr: [{ th: ["A"] }, { th: ["B"] }] }] }, { tbody: [{ tr: [{ td: ["1"] }, { td: ["2"] }] }] }] }
        ])
        expect(parseMarkdown("| A | B |\n|---|--:|\n| 1 | 2 |")[0].children[1].children[0].children[1].align).toBe("right")
    })
})

describe("allowedLink", () => {
    it("allows only https links to listed hosts", () => {
        expect(allowedLink("https://docs.example.com/a", ["docs.example.com"])).toBe(true)
        expect(allowedLink("http://docs.example.com/a", ["docs.example.com"])).toBe(false)
        expect(allowedLink("https://evil.example/a", ["docs.example.com"])).toBe(false)
        expect(allowedLink("javascript:alert(1)", ["docs.example.com"])).toBe(false)
    })
})
