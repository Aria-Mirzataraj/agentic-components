// The chat server with nothing but Node's built-in http module.
//
//     node server/node/server.js                         # the scripted model: no key needed
//     AGENTIC_MODEL=anthropic node server/node/server.js # Claude (npm install @anthropic-ai/sdk; set ANTHROPIC_API_KEY)
//     AGENTIC_MODEL=openai AGENTIC_OPENAI_MODEL=... node server/node/server.js   (npm install openai)
//
// Settings come from environment variables, so no key is ever written in a file:
//     PORT                       default 8000
//     AGENTIC_ALLOWED_ORIGINS    pages on other origins that may call this server, comma-separated
//                                (default http://localhost:5173, the demos)
//     AGENTIC_OPENAI_BASE_URL    for OpenAI-compatible servers other than OpenAI itself
//
// Express, Fastify or Hono work the same way: parse the body with parseRequest, then write each chunk of
// streamEvents(runAgent(...)) to the response.

import { createServer } from "node:http"
import { pathToFileURL } from "node:url"
import { runAgent } from "./agent.js"
import { ProtocolError, STREAM_HEADERS, chooseFraming, parseRequest, streamEvents } from "./agentic-protocol.js"
import { EXAMPLE_TOOLS } from "./tools.js"

/** @typedef {import("./agent.js").Model} Model */

const SYSTEM =
    "You are a helpful assistant inside a chat window. Keep answers short and use Markdown for structure. " +
    "You have tools: use get_time for the current time, and save_note when the person asks you to remember something."

const ALLOWED_ORIGINS = (process.env.AGENTIC_ALLOWED_ORIGINS ?? "http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)

const CONFIG = {
    title: "Agentic assistant",
    subtitle: "Powered by your own server",
    welcome: { title: "How can I help?", suggestions: ["What time is it?", "note: buy milk"] }
}

/** The largest request accepted, in bytes. A whole conversation is sent each time, but not megabytes of it. */
const MAX_BODY = 1_000_000

/** The model the environment asks for. Each adapter is loaded only when chosen, so you install only its package. */
/** @returns {Promise<Model>} */
async function makeModel() {
    const choice = process.env.AGENTIC_MODEL ?? "scripted"
    if (choice === "anthropic") return new (await import("./adapters/anthropic.js")).AnthropicModel({ system: SYSTEM })
    if (choice === "openai") {
        const model = process.env.AGENTIC_OPENAI_MODEL
        if (!model) throw new Error("set AGENTIC_OPENAI_MODEL to the model's name")
        const baseURL = process.env.AGENTIC_OPENAI_BASE_URL
        return new (await import("./adapters/openai-compatible.js")).OpenAICompatibleModel(model, { system: SYSTEM, ...(baseURL ? { baseURL } : {}) })
    }
    if (choice === "scripted") return new (await import("./adapters/scripted.js")).ScriptedModel()
    throw new Error(`AGENTIC_MODEL=${choice} is not one of: scripted, anthropic, openai`)
}

/**
 * @param {import("node:http").IncomingMessage} request
 * @returns {Promise<string>}
 */
async function readBody(request) {
    let body = ""
    for await (const chunk of request) {
        body += chunk
        if (body.length > MAX_BODY) throw new ProtocolError("the request is too large")
    }
    return body
}

/**
 * @param {Model} model
 * @param {typeof EXAMPLE_TOOLS} tools
 */
export function createChatServer(model, tools = EXAMPLE_TOOLS) {
    return createServer(async (request, response) => {
        const origin = request.headers.origin
        if (origin && ALLOWED_ORIGINS.includes(origin)) {
            // Lets the pages in ALLOWED_ORIGINS call this server from a browser (CORS).
            response.setHeader("access-control-allow-origin", origin)
            response.setHeader("access-control-allow-headers", "content-type")
            response.setHeader("vary", "origin")
        }
        /** @param {number} status @param {unknown} value */
        const json = (status, value) => void response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(value))

        if (request.method === "OPTIONS") return void response.writeHead(204).end()
        if (request.method === "GET" && request.url === "/chat/config") return json(200, CONFIG)
        if (request.method === "GET" && request.url === "/health") return json(200, { ok: true })
        if (request.method !== "POST" || request.url !== "/chat") return json(404, { error: "not found" })

        let body
        try {
            body = parseRequest(await readBody(request))
        } catch (problem) {
            if (problem instanceof ProtocolError) return json(400, { error: problem.message })
            throw problem
        }
        const framing = chooseFraming(request.headers.accept)
        response.writeHead(200, { "content-type": framing.mediaType, ...STREAM_HEADERS })
        // Stop asking the model if the person closes the page mid-answer.
        const events = runAgent(body, model, tools)
        response.on("close", () => void events.return(undefined))
        for await (const chunk of streamEvents(events, framing)) {
            if (response.destroyed) break
            response.write(chunk)
        }
        response.end()
    })
}

// Started directly (node server/node/server.js), not imported by a test.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const port = Number(process.env.PORT ?? 8000)
    createChatServer(await makeModel()).listen(port, "127.0.0.1", () => console.log(`Listening on http://localhost:${port}/chat`))
}
