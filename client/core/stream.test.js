import { describe, expect, it } from "vitest"
import { lines, parseNdjson, parseSse, readEvents } from "./stream.js"

/** Chunks as a network delivers them: split anywhere, even inside a line. */
async function* chunks(...parts) {
    yield* parts
}
const collect = async (iterable) => {
    const out = []
    for await (const value of iterable) out.push(value)
    return out
}

describe("lines", () => {
    it("joins a line split across chunks and handles \\r\\n", async () => {
        expect(await collect(lines(chunks("ab", "c\r\nde", "f\n", "g")))).toEqual(["abc", "def", "g"])
    })
})

describe("framings", () => {
    it("reads NDJSON", async () => {
        expect(await collect(parseNdjson(chunks('{"a":1}\n\n{"b"', ":2}\n")))).toEqual([{ a: 1 }, { b: 2 }])
    })

    it("reads SSE, skipping comments and other fields", async () => {
        const text = ': keep-alive\n\nevent: message\ndata: {"a":1}\n\ndata:{"b":2}\n\n'
        expect(await collect(parseSse(chunks(text.slice(0, 20), text.slice(20))))).toEqual([{ a: 1 }, { b: 2 }])
    })

    it("chooses the framing from the response's Content-Type", async () => {
        const body = 'data: {"type":"text.delta","text":"Hi"}\n\ndata: {"type":"done"}\n\n'
        const response = new Response(body, { headers: { "content-type": "text/event-stream" } })
        expect(await collect(readEvents(response))).toEqual([{ type: "text.delta", text: "Hi" }, { type: "done" }])
    })
})
