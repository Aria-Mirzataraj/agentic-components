// The server for the chat. It passes your messages to an AI and sends the answers back.
//
// Start it with:   npm install   (only the first time)
//                  npm start
// Then open:       http://localhost:8000
//
// You can change the settings just below. Everything after them is explained as you go.

import { readFile } from "node:fs/promises"
import { createServer } from "node:http"
import { extname, join, normalize } from "node:path"
import { fileURLToPath } from "node:url"

// ==== Settings: change these to make the chat your own ===============================================================

// Which AI answers the messages?
//   "ollama"  Free. The AI runs on your own computer. Install it first from https://ollama.com
//   "claude"  Claude, by Anthropic. Needs an API key, which costs money (ask an adult).
//   "openai"  OpenAI, or any service that works the same way. Needs an API key too.
const AI = process.env.AI ?? "ollama"

// Which model (the AI's "brain") to use. Leave it empty to use the usual one for the AI you picked.
let MODEL = process.env.MODEL ?? ""

// The AI's instructions: who it is and how it should answer. Try changing it!
// For example: "You are a pirate. Answer every question like a pirate would."
const SYSTEM_PROMPT = "You are a friendly, helpful assistant. Answer clearly and briefly."

// =====================================================================================================================

const DEFAULT_MODELS = { ollama: "llama3.2", claude: "claude-opus-5-5", openai: "" }
MODEL = MODEL || DEFAULT_MODELS[AI] || ""
const PORT = Number(process.env.PORT ?? 8000)
const OLLAMA_URL = process.env.OLLAMA_URL ?? "http://localhost:11434/v1" // where Ollama listens on your computer

// Limits, because a public chat can be used by anyone, and paid AIs charge for every answer.
const MAX_MESSAGES = 40
const MAX_CHARACTERS = 20_000
const MAX_ANSWER_TOKENS = 16_000 // an upper limit, not a target; it includes any thinking the model does first

// What to tell you (in this window) when something goes wrong, for each AI.
const HINTS = {
    ollama: `Is Ollama running? Open the Ollama app, then run:  ollama pull ${MODEL || "llama3.2"}`,
    claude: "Did you set ANTHROPIC_API_KEY? See the guide (README.md) for how.",
    openai: "Did you set OPENAI_API_KEY and MODEL? See the guide (README.md) for how."
}

// ---- Talking to the AI ----------------------------------------------------------------------------------------------
// Each function sends the conversation to an AI and hands back ("yields") the answer in small pieces as it is written,
// so the chat can show it word by word instead of making you wait for the whole thing.

/** Claude, through Anthropic's official package. */
async function* askClaude(messages) {
    const { default: Anthropic } = await import("@anthropic-ai/sdk")
    const client = new Anthropic() // finds your key in ANTHROPIC_API_KEY
    const stream = client.messages.stream({ model: MODEL, max_tokens: MAX_ANSWER_TOKENS, system: SYSTEM_PROMPT, messages })
    for await (const event of stream) {
        if (event.type === "content_block_delta" && event.delta.type === "text_delta") yield { text: event.delta.text }
    }
    const final = await stream.finalMessage()
    if (final.stop_reason === "refusal") yield { error: "The AI decided not to answer this one." }
    else if (final.stop_reason === "max_tokens") yield { error: "The answer was too long and got cut short." }
}

/** OpenAI, or anything that works the same way (Ollama does), through the official openai package. */
async function* askOpenAI(messages, options = {}) {
    const { default: OpenAI } = await import("openai")
    const client = new OpenAI(options) // without options, uses OPENAI_API_KEY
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

/** Ollama speaks the same language as OpenAI, so it uses the same function, pointed at your own computer. */
function askOllama(messages) {
    return askOpenAI(messages, { baseURL: OLLAMA_URL, apiKey: "ollama" }) // Ollama needs no key, but one must be given
}

/** Writes the answer in the chat's format: one "data:" line per piece, then [DONE]. */
async function answer(messages, response) {
    const ask = { ollama: askOllama, claude: askClaude, openai: askOpenAI }[AI]
    try {
        for await (const event of ask(messages)) {
            if (response.destroyed) return // the chat was closed, so stop asking the AI
            response.write(`data: ${JSON.stringify(event)}\n\n`)
        }
    } catch (error) {
        // The details are printed here, for you. The chat only shows a short message, because error details can
        // include private things (like parts of your key) that visitors should never see.
        console.error(`\nSomething went wrong talking to the AI: ${error.message}\n${HINTS[AI]}\n`)
        response.write(`data: ${JSON.stringify({ error: "The AI could not answer. Check the server window to see why." })}\n\n`)
    }
    response.end("data: [DONE]\n\n")
}

// ---- Checking what the chat sent ------------------------------------------------------------------------------------

/**
 * The conversation the chat sent, or null if it doesn't look right. Anyone on the internet could send anything to a
 * server, not just your chat, so a good server checks everything it receives: here, that it is a list of messages from
 * "user" and "assistant", and that it isn't too long.
 */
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

// If your web page lives at a different address from this server, the browser asks the server for permission first
// (this is called "CORS"). List those addresses in ALLOWED_ORIGINS. The demo page comes from this server, so it is fine.
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS ?? "").split(",").map((o) => o.trim()).filter(Boolean)

const CHAT_FOLDER = fileURLToPath(new URL("../../chat/", import.meta.url))
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml" }

/** Shows the demo page (from the chat folder), so http://localhost:8000 has something to open. */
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
    // The two headers ask anything between here and the browser to pass each piece on straight away, not save it up.
    response.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", "X-Accel-Buffering": "no" })
    await answer(messages, response)
})

if (!(AI in DEFAULT_MODELS)) {
    console.error(`AI is set to "${AI}", but it must be "ollama", "claude" or "openai".`)
    process.exit(1)
}
if (!MODEL) {
    console.error("Please set MODEL to the name of the model you want to use.")
    process.exit(1)
}
server.listen(PORT, "127.0.0.1", () => {
    console.log(`\nYour chat is running, using ${AI} (${MODEL}).`)
    console.log(`Open http://localhost:${PORT} in your browser. To stop the server, press Ctrl+C here.\n`)
})
