// Tests for chat/agentic-chat.js: its Markdown parser and its reading of the server's stream. The file is a browser
// script, so it is run here in a small sandbox that stands in for the few browser objects it needs when it loads.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import vm from "node:vm"

const source = readFileSync(new URL("../chat/agentic-chat.js", import.meta.url), "utf8")
let AgenticChat
vm.runInNewContext(source, {
    HTMLElement: class {},
    customElements: { get: () => undefined, define: (_name, element) => (AgenticChat = element) },
    window: { matchMedia: () => ({}) },
    TextDecoder
})

/** A compact view of a parsed tree: tags and text only. */
// Copied through JSON first: objects made inside the sandbox have the sandbox's prototypes, which strict equality rejects.
const show = (nodes) => plain(JSON.parse(JSON.stringify(nodes)))
const plain = (nodes) => nodes.map((n) => (n.type === "text" ? n.value : n.type === "link" ? { a: n.href, c: plain(n.children) } : { [n.tag]: plain(n.children) }))

test("Markdown: inline formatting and links", () => {
    assert.deepEqual(show(AgenticChat.parseMarkdown("a **b** _c_ `d*e*` [f](https://x.org)")), [
        { p: ["a ", { strong: ["b"] }, " ", { em: ["c"] }, " ", { code: ["d*e*"] }, " ", { a: "https://x.org", c: ["f"] }] }
    ])
})

test("Markdown: HTML stays text", () => {
    assert.deepEqual(show(AgenticChat.parseMarkdown("<img src=x onerror=alert(1)>")), [{ p: ["<img src=x onerror=alert(1)>"] }])
})

test("Markdown: snake_case and escaped stars are not emphasis", () => {
    assert.deepEqual(show(AgenticChat.parseMarkdown("snake_case_name \\*not\\*")), [{ p: ["snake_case_name *not*"] }])
})

test("Markdown: headings, nested lists, code blocks, quotes and tables", () => {
    const markdown = "# Title\n\n- a\n  - b\n- c\n\n1. one\n\n```js\nconst x = **1**\n```\n\n> quoted\n\n| A | B |\n|---|---|\n| 1 | 2 |"
    assert.deepEqual(show(AgenticChat.parseMarkdown(markdown)), [
        { h1: ["Title"] },
        { ul: [{ li: ["a", { ul: [{ li: ["b"] }] }] }, { li: ["c"] }] },
        { ol: [{ li: ["one"] }] },
        { pre: [{ code: ["const x = **1**"] }] },
        { blockquote: [{ p: ["quoted"] }] },
        { table: [{ thead: [{ tr: [{ th: ["A"] }, { th: ["B"] }] }] }, { tbody: [{ tr: [{ td: ["1"] }, { td: ["2"] }] }] }] }
    ])
})

test("Reading the stream: lines split across network chunks are put back together", async () => {
    const chunks = ['data: {"text":"He', 'llo"}\r\n\r\ndata: {"te', 'xt":"!"}\n\n', "data: [DONE]\n\n"]
    const body = new ReadableStream({
        start(controller) {
            for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk))
            controller.close()
        }
    })
    const seen = []
    for await (const data of AgenticChat.readServerEvents({ body })) seen.push(data)
    assert.deepEqual(seen, ['{"text":"Hello"}', '{"text":"!"}', "[DONE]"])
})

test("the file is plain ASCII, so it reads correctly even on pages that do not declare a character set", () => {
    assert.equal(/[^\x00-\x7F]/.test(source), false)
})
