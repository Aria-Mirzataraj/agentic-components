// Each provider file is given a recorded example of its provider's streamed answer, in place of the real network.
// The tests check two things: the request it sends has that provider's shape, and it reads the text back out.
import assert from "node:assert/strict"
import { afterEach, test } from "node:test"
import { claude } from "../providers/claude.ts"
import { gemini } from "../providers/gemini.ts"
import { ollama } from "../providers/ollama.ts"
import { openai } from "../providers/openai.ts"
import { streamedObjects, type Message, type Provider } from "../providers/shared.ts"

const conversation: Message[] = [
    { role: "system", content: "Be brief." },
    { role: "user", content: "Hi" },
    { role: "assistant", content: "Hello!" },
    { role: "user", content: "Bye" }
]

const realFetch = globalThis.fetch
afterEach(() => void (globalThis.fetch = realFetch))

/** Runs a provider against a pretend network. Returns the request it sent and the text it produced. */
async function run(provider: Provider, streamed: string, status = 200) {
    let sent: { url: string; headers: Record<string, string>; body: any }
    globalThis.fetch = async (url, init) => {
        sent = { url: String(url), headers: init!.headers as Record<string, string>, body: JSON.parse(init!.body as string) }
        return new Response(streamed, { status })
    }
    let text = ""
    for await (const piece of provider(conversation)) text += piece
    return { sent: sent!, text }
}

test("OpenAI: messages go as they are, text comes from choices[0].delta.content", async () => {
    const { sent, text } = await run(
        openai,
        'data: {"choices":[{"delta":{"role":"assistant","content":""}}]}\n\n' +
            'data: {"choices":[{"delta":{"content":"See "}}]}\n\n' +
            'data: {"choices":[{"delta":{"content":"you!"}}]}\n\n' +
            'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\n' +
            "data: [DONE]\n\n"
    )
    assert.equal(sent.url, "https://api.openai.com/v1/chat/completions")
    assert.match(sent.headers.Authorization, /^Bearer /)
    assert.deepEqual(sent.body.messages, conversation)
    assert.equal(text, "See you!")
})

test("Claude: the system prompt moves to its own field, text comes from text_delta events", async () => {
    const { sent, text } = await run(
        claude,
        'event: message_start\ndata: {"type":"message_start","message":{}}\n\n' +
            'event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"thinking_delta","thinking":"hm"}}\n\n' +
            'event: content_block_delta\ndata: {"type":"content_block_delta","index":1,"delta":{"type":"text_delta","text":"See "}}\n\n' +
            'event: content_block_delta\ndata: {"type":"content_block_delta","index":1,"delta":{"type":"text_delta","text":"you!"}}\n\n' +
            'event: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"end_turn"}}\n\n' +
            'event: message_stop\ndata: {"type":"message_stop"}\n\n'
    )
    assert.equal(sent.url, "https://api.anthropic.com/v1/messages")
    assert.ok("x-api-key" in sent.headers && "anthropic-version" in sent.headers)
    assert.equal(sent.body.system, "Be brief.")
    assert.deepEqual(sent.body.messages, conversation.slice(1))
    assert.ok(sent.body.max_tokens > 0)
    assert.equal(text, "See you!")
})

test("Claude: an error in the middle of the stream is thrown", async () => {
    await assert.rejects(run(claude, 'event: error\ndata: {"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}\n\n'), /Overloaded/)
})

test("Gemini: messages become contents with parts, assistant becomes model", async () => {
    const { sent, text } = await run(
        gemini,
        'data: {"candidates":[{"content":{"role":"model","parts":[{"text":"planning","thought":true}]}}]}\r\n\r\n' +
            'data: {"candidates":[{"content":{"role":"model","parts":[{"text":"See "}]}}]}\r\n\r\n' +
            'data: {"candidates":[{"content":{"role":"model","parts":[{"text":"you!"}]},"finishReason":"STOP"}]}\r\n\r\n'
    )
    assert.match(sent.url, /^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\/.+:streamGenerateContent\?alt=sse$/)
    assert.ok("x-goog-api-key" in sent.headers)
    assert.deepEqual(sent.body.system_instruction, { parts: [{ text: "Be brief." }] })
    assert.deepEqual(sent.body.contents, [
        { role: "user", parts: [{ text: "Hi" }] },
        { role: "model", parts: [{ text: "Hello!" }] },
        { role: "user", parts: [{ text: "Bye" }] }
    ])
    assert.equal(text, "See you!")
})

test("Ollama: messages go as they are, text comes from message.content on each line", async () => {
    const { sent, text } = await run(
        ollama,
        '{"message":{"role":"assistant","content":"See "},"done":false}\n' +
            '{"message":{"role":"assistant","content":"you!"},"done":false}\n' +
            '{"message":{"role":"assistant","content":""},"done":true}\n'
    )
    assert.equal(sent.url, "http://localhost:11434/api/chat")
    assert.deepEqual(sent.body.messages, conversation)
    assert.equal(text, "See you!")
})

test("a provider's refusal is thrown with its status and explanation", async () => {
    await assert.rejects(run(openai, '{"error":{"message":"Incorrect API key"}}', 401), /api\.openai\.com answered 401.*Incorrect API key/)
})

test("a line split across two network chunks is put back together", async () => {
    const encoder = new TextEncoder()
    const body = new ReadableStream({
        start(controller) {
            for (const chunk of ['{"a":', '1}\n{"a"', ":2}"]) controller.enqueue(encoder.encode(chunk))
            controller.close()
        }
    })
    const seen = []
    for await (const object of streamedObjects(new Response(body))) seen.push(object)
    assert.deepEqual(seen, [{ a: 1 }, { a: 2 }])
})
