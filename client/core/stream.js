// Reading a streamed HTTP response as protocol events. The events are JSON objects; the "framing" is only how they are
// separated on the wire. Two framings are read here, and the server chooses:
//
//   NDJSON (application/x-ndjson): one JSON object per line.
//       {"type":"text.delta","text":"Hel"}
//       {"type":"done"}
//
//   SSE (text/event-stream): each event on a `data:` line, followed by a blank line.
//       data: {"type":"text.delta","text":"Hel"}
//
//       data: {"type":"done"}
//
// Either way, a network chunk can end in the middle of a line, so text is buffered until a full line has arrived.
// See docs/concepts/wire-framing.md.

import { toEvent } from "./conversation.js"

/** @typedef {import("./protocol.js").ChatEvent} ChatEvent */

/**
 * Splits a stream of text chunks into whole lines. The last, unfinished line waits for the next chunk.
 *
 * @param {AsyncIterable<string>} chunks
 * @returns {AsyncGenerator<string>}
 */
export async function* lines(chunks) {
    let buffered = ""
    for await (const chunk of chunks) {
        buffered += chunk
        const parts = buffered.split(/\r?\n/)
        buffered = parts.pop() ?? ""
        yield* parts
    }
    if (buffered !== "") yield buffered
}

/**
 * NDJSON: every non-empty line is one JSON value.
 *
 * @param {AsyncIterable<string>} chunks
 * @returns {AsyncGenerator<unknown>}
 */
export async function* parseNdjson(chunks) {
    for await (const line of lines(chunks)) if (line.trim() !== "") yield JSON.parse(line)
}

/**
 * SSE: `data:` lines are collected until a blank line ends the event. Comment lines (starting with `:`, often sent to
 * keep a connection open) and other fields (`event:`, `id:`, `retry:`) are not used by this protocol and are skipped.
 *
 * @param {AsyncIterable<string>} chunks
 * @returns {AsyncGenerator<unknown>}
 */
export async function* parseSse(chunks) {
    /** @type {string[]} */
    let data = []
    for await (const line of lines(chunks)) {
        if (line === "") {
            if (data.length > 0) yield JSON.parse(data.join("\n"))
            data = []
        } else if (line.startsWith("data:")) {
            data.push(line.slice(line.startsWith("data: ") ? 6 : 5))
        }
    }
    if (data.length > 0) yield JSON.parse(data.join("\n"))
}

/**
 * The chunks of a stream, read with a reader rather than `for await (... of stream)`, which not every browser supports
 * on a ReadableStream yet.
 *
 * @template T
 * @param {ReadableStream<T>} stream
 * @returns {AsyncGenerator<T>}
 */
async function* chunksOf(stream) {
    const reader = stream.getReader()
    try {
        for (;;) {
            const { done, value } = await reader.read()
            if (done) return
            yield value
        }
    } finally {
        reader.releaseLock()
    }
}

/**
 * The events in an HTTP response, in either framing, chosen by its Content-Type. Values that are not events this
 * client understands are skipped (see `toEvent`).
 *
 * @param {Response} response
 * @returns {AsyncGenerator<ChatEvent>}
 */
export async function* readEvents(response) {
    if (!response.body) throw new Error("the response has no body")
    const text = chunksOf(response.body.pipeThrough(new TextDecoderStream()))
    const sse = (response.headers.get("content-type") ?? "").includes("text/event-stream")
    for await (const value of sse ? parseSse(text) : parseNdjson(text)) {
        const event = toEvent(value)
        if (event) yield event
    }
}
