// A chat server for <agentic-chat>, in one file, using only Node's built-in web server.
//
//     npm install
//     export ANTHROPIC_API_KEY=...      # your key, from console.anthropic.com
//     npm start
//
// Then open http://localhost:8000. The server also serves the demo page from ../../chat, so the chat works straight
// away.
//
// What it does: the chat POSTs the conversation to /api/chat, and this server asks a model to continue it, passing the
// answer back piece by piece as it is written ("streaming"), in the format the chat reads:
//
//     data: {"text": "Hello"}
//     data: {"text": " there!"}
//     data: [DONE]
//
// Settings come from environment variables, so no key is ever written in the code:
//
//     PROVIDER          anthropic (the default) or openai
//     MODEL             the model to use; defaults to claude-opus-5-5 for anthropic, required for openai
//     ANTHROPIC_API_KEY your Anthropic key            (PROVIDER=anthropic)
//     OPENAI_API_KEY    your OpenAI key               (PROVIDER=openai)
//     OPENAI_BASE_URL   another OpenAI-compatible API, such as http://localhost:11434/v1 for Ollama
//     ALLOWED_ORIGINS   other websites allowed to call this server, comma-separated (see README.md)
//     PORT              default 8000

import { readFile } from "node:fs/promises"
import { createServer } from "node:http"
import { extname, join, normalize } from "node:path"
import { fileURLToPath } from "node:url"

const PROVIDER = process.env.PROVIDER ?? "anthropic"
const MODEL = process.env.MODEL ?? (PROVIDER === "anthropic" ? "claude-opus-5-5" : "")
const PORT = Number(process.env.PORT ?? 8000)

// What the model is told before every conversation. Change it to give your assistant its job and its voice.
const SYSTEM_PROMPT = "You are a helpful assistant on a website. Answer clearly and briefly. Use Markdown when it helps."

// Limits, because every answer costs money and anyone who can see the page can send messages.
const MAX_MESSAGES = 40
const MAX_CHARACTERS = 20_000
const MAX_ANSWER_TOKENS = 16_000 // an upper limit, not a target; it includes any thinking the model does first

// ---- Talking to the model -------------------------------------------------------------------------------------------
// Each function takes the conversation and yields pieces of the answer as they arrive. To use another provider, write
// one more function like these and choose it in answer() below.

/** Claude, through Anthropic's official package. */
async function* askAnthropic(messages) {
    const { default: Anthropic } = await import("@anthropic-ai/sdk")
    const client = new Anthropic() // reads ANTHROPIC_API_KEY
    const stream = client.messages.stream({ model: MODEL, max_tokens: MAX_ANSWER_TOKENS, system: SYSTEM_PROMPT, messages })
    for await (const event of stream) {
        if (event.type === "content_block_delta" && event.delta.type === "text_delta") yield { text: event.delta.text }
    }
    const final = await stream.finalMessage()
    if (final.stop_reason === "refusal") yield { error: "The model declined to answer this." }
    else if (final.stop_reason === "max_tokens") yield { error: "The answer was too long and was cut short." }
}

/** Any OpenAI-compatible API (OpenAI, Ollama, LM Studio, vLLM, OpenRouter...), through the official openai package. */
async function* askOpenAI(messages) {
    const { default: OpenAI } = await import("openai")
    const client = new OpenAI() // reads OPENAI_API_KEY and OPENAI_BASE_URL
    const stream = await client.chat.completions.create({
        model: MODEL,
        messages: [{ role: "system", content: SYSTEM_PROMPT }, ...messages],
        max_tokens: MAX_ANSWER_TOKENS,
        stream: true
    })
    for await (const chunk of stream) {
        const text = chunk.choices[0]?.delta?.content
        if (text) yield { text }
    }
}

/** Writes the answer in the chat's format: one "data:" line per piece, then [DONE]. */
async function answer(messages, response) {
    const ask = PROVIDER === "anthropic" ? askAnthropic : askOpenAI
    try {
        for await (const event of ask(messages)) {
            if (response.destroyed) return // the visitor closed the page: stop asking the model
            response.write(`data: ${JSON.stringify(event)}\n\n`)
        }
    } catch (error) {
        // The real error goes to this terminal. The visitor gets a plain message: provider errors can contain details
        // about your account that strangers should not see.
        console.error("The model call failed:", error)
        response.write(`data: ${JSON.stringify({ error: "Something went wrong. Please try again." })}\n\n`)
    }
    response.end("data: [DONE]\n\n")
}

// ---- Checking what the browser sent ---------------------------------------------------------------------------------

/** The conversation from a request, or null if it is not one. Anything can be sent to a server, so check it all. */
function clean(body) {
    const messages = body?.messages
    if (!Array.isArray(messages) || messages.length === 0 || messages.length > MAX_MESSAGES) return null
    const cleaned = []
    for (const message of messages) {
        if (!["user", "assistant"].includes(message?.role) || typeof message.content !== "string") return null
        cleaned.push({ role: message.role, content: message.content })
    }
    const characters = cleaned.reduce((total, m) => total + m.content.length, 0)
    if (cleaned.at(-1).role !== "user" || characters > MAX_CHARACTERS) return null
    return cleaned
}

async function readJson(request) {
    let body = ""
    for await (const chunk of request) {
        body += chunk
        if (body.length > 100_000) throw new Error("too large")
    }
    return JSON.parse(body)
}

// ---- The web server -------------------------------------------------------------------------------------------------

// Browsers only let a page call a server on another address if that server allows it ("CORS"). The demo page is served
// from this same server, so it needs nothing here. List your website if it lives somewhere else.
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS ?? "").split(",").map((o) => o.trim()).filter(Boolean)

const CHAT_FOLDER = fileURLToPath(new URL("../../chat/", import.meta.url))
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml" }

/** Serves the demo page and the chat file, if they are where this repository keeps them. */
async function serveFile(path, response) {
    // normalize() and the check below stop requests such as /../../secret.txt from reaching files outside the folder.
    const file = join(CHAT_FOLDER, normalize(path === "/" ? "/index.html" : path))
    if (!file.startsWith(CHAT_FOLDER)) return response.writeHead(404).end()
    try {
        const content = await readFile(file)
        response.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream" }).end(content)
    } catch {
        response.writeHead(404).end("Not found")
    }
}

const server = createServer(async (request, response) => {
    const origin = request.headers.origin
    if (origin && ALLOWED_ORIGINS.includes(origin)) {
        response.setHeader("Access-Control-Allow-Origin", origin)
        response.setHeader("Access-Control-Allow-Headers", "Content-Type")
    }
    const path = new URL(request.url, "http://localhost").pathname

    if (request.method === "OPTIONS") return response.writeHead(204).end() // the browser's CORS check before a POST
    if (request.method === "GET") return serveFile(path, response)
    if (request.method !== "POST" || path !== "/api/chat") return response.writeHead(404).end()

    let messages = null
    try {
        messages = clean(await readJson(request))
    } catch {
        // not JSON, or too large: answered below like any other bad request
    }
    if (!messages) {
        response.writeHead(400, { "Content-Type": "application/json" })
        return response.end(JSON.stringify({ error: 'Send {"messages": [...]}, ending with a message from the user.' }))
    }
    // "no-cache" and "X-Accel-Buffering: no" ask anything between here and the browser to pass each piece on at once.
    response.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", "X-Accel-Buffering": "no" })
    await answer(messages, response)
})

if (!["anthropic", "openai"].includes(PROVIDER)) throw new Error("PROVIDER must be anthropic or openai.")
if (!MODEL) throw new Error("Set MODEL to the name of the model to use.")
server.listen(PORT, "127.0.0.1", () => console.log(`Chat server using ${PROVIDER} (${MODEL}). Open http://localhost:${PORT}`))
