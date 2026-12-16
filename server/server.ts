// A small server that sits between your React app and the AI.
//
// Why it exists: an API key is a password that costs money when used. Anything in your React code can be read by
// every visitor, so the key has to live somewhere they can't see. That place is this server.
//
// Start it with:   node server/server.ts          (Node 22.18 or newer, nothing to install)
// The guide is in README.md, next to this file.
import { createServer } from "node:http"
import { claude } from "../providers/claude.ts"
import { gemini } from "../providers/gemini.ts"
import { ollama } from "../providers/ollama.ts"
import { openai } from "../providers/openai.ts"
import type { Message, Provider } from "../providers/shared.ts"

// ---- Settings -------------------------------------------------------------------------------------------------------

// Which AI answers: "ollama", "openai", "claude" or "gemini".
const AI = process.env.AI ?? "ollama"

// The AI's instructions. When this is set, it replaces any system message the browser sends, so a visitor
// can't swap your instructions for their own. Leave it empty to pass the conversation through untouched.
const SYSTEM_PROMPT = process.env.SYSTEM_PROMPT ?? ""

// The address of your React app. Browsers refuse to let a page talk to a server unless the server names it here.
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN ?? "http://localhost:5173"

const PORT = Number(process.env.PORT ?? 8000)

// The largest conversation accepted, in characters. Paid providers charge by length, and anyone can call this server.
const MAX_CHARACTERS = 100_000

// ---------------------------------------------------------------------------------------------------------------------

const providers: Record<string, Provider> = { ollama, openai, claude, gemini }
const provider = providers[AI]
if (!provider) throw new Error(`AI is "${AI}", but it has to be one of: ${Object.keys(providers).join(", ")}`)

/** Checks that what the browser sent really is a conversation, and returns it. Throws if it isn't. */
function readMessages(body: string): Message[] {
    if (body.length > MAX_CHARACTERS) throw new Error("The conversation is too long.")
    const { messages } = JSON.parse(body)
    const valid =
        Array.isArray(messages) &&
        messages.length > 0 &&
        messages.every((message) => ["system", "user", "assistant"].includes(message?.role) && typeof message?.content === "string")
    if (!valid) throw new Error('Send {"messages": [{"role": "user", "content": "Hi"}]}')
    const conversation: Message[] = messages.map(({ role, content }) => ({ role, content }))
    if (!SYSTEM_PROMPT) return conversation
    return [{ role: "system", content: SYSTEM_PROMPT }, ...conversation.filter((message) => message.role !== "system")]
}

const server = createServer(async (request, response) => {
    response.setHeader("Access-Control-Allow-Origin", ALLOWED_ORIGIN)
    response.setHeader("Access-Control-Allow-Headers", "Content-Type")
    if (request.method === "OPTIONS") return response.writeHead(204).end() // the browser asking "may I?" first
    if (request.method !== "POST" || request.url !== "/chat") return response.writeHead(404).end("Not found")

    let messages: Message[]
    try {
        let body = ""
        for await (const chunk of request) {
            body += chunk
            if (body.length > MAX_CHARACTERS) break
        }
        messages = readMessages(body)
    } catch (error) {
        return response.writeHead(400).end(String(error instanceof Error ? error.message : error))
    }

    // The answer goes back as plain text, written piece by piece as the AI produces it.
    try {
        for await (const text of provider(messages)) {
            if (!response.headersSent) response.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" })
            response.write(text)
        }
        if (!response.headersSent) response.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" })
        response.end()
    } catch (error) {
        console.error(error) // the full reason stays here, in your terminal
        if (response.headersSent) return response.destroy() // part of the answer was already sent: cut the line
        response.writeHead(502).end(`The AI could not answer. Look at the server's terminal for the reason.`)
    }
})

server.listen(PORT, () => console.log(`Chat server ready at http://localhost:${PORT}/chat, answering with ${AI}.`))
