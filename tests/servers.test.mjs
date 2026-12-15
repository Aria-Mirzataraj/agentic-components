// End-to-end tests for both servers. Each runs as a real process, talking to fake AIs on this machine (a fake Ollama
// and a fake Claude), so no key is needed and nothing is billed. A server whose packages are not installed is skipped:
//   Node:   cd servers/node && npm install
//   Python: python -m pip install -r servers/python/requirements.txt   (set PYTHON to choose the interpreter)
import assert from "node:assert/strict"
import { spawn, spawnSync } from "node:child_process"
import { existsSync } from "node:fs"
import { createServer } from "node:http"
import { after, before, describe, test } from "node:test"

const root = new URL("../", import.meta.url).pathname
const python = process.env.PYTHON ?? "python3"
const received = { ollama: [], claude: [] }

/** A fake AI that answers "Hello there!" in two pieces, in the format of Ollama (OpenAI-style) or of Claude. */
function fakeAI(kind) {
    return createServer(async (request, response) => {
        let body = ""
        for await (const chunk of request) body += chunk
        received[kind].push(JSON.parse(body))
        response.writeHead(200, { "content-type": "text/event-stream" })
        if (kind === "ollama") {
            const piece = (text) => `data: ${JSON.stringify({ id: "x", object: "chat.completion.chunk", created: 0, model: "m", choices: [{ index: 0, delta: { content: text }, finish_reason: null }] })}\n\n`
            return response.end(piece("Hello") + piece(" there!") + "data: [DONE]\n\n")
        }
        const message = { id: "m", type: "message", role: "assistant", model: "x", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 0 } }
        const events = [
            { type: "message_start", message },
            { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
            { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Hello" } },
            { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: " there!" } },
            { type: "content_block_stop", index: 0 },
            { type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 2 } },
            { type: "message_stop" }
        ]
        response.end(events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(""))
    })
}
const fakes = { ollama: fakeAI("ollama"), claude: fakeAI("claude") }
before(() => Promise.all(Object.values(fakes).map((fake) => new Promise((resolve) => fake.listen(0, "127.0.0.1", resolve)))))
after(() => Object.values(fakes).forEach((fake) => fake.close()))

/** Starts a server process with some settings, and resolves once it is listening. */
function start(server, port, settings) {
    const child = spawn(server.command, server.args, { cwd: root, env: { ...process.env, PORT: String(port), ...settings }, stdio: ["ignore", "pipe", "pipe"] })
    let output = ""
    child.stdout.on("data", (chunk) => (output += chunk))
    child.stderr.on("data", (chunk) => (output += chunk))
    child.output = () => output
    return new Promise((resolve, reject) => {
        const poll = setInterval(async () => {
            try {
                await fetch(`http://127.0.0.1:${port}/`)
                clearInterval(poll)
                resolve(child)
            } catch {}
        }, 100)
        child.on("exit", (code) => (clearInterval(poll), reject(new Error(`exited with ${code}: ${output}`))))
    })
}

const ask = (port, messages = [{ role: "user", content: "Hi" }]) =>
    fetch(`http://127.0.0.1:${port}/api/chat`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ messages }) })

/** The events in a streamed answer, parsed. */
async function events(response) {
    const text = await response.text()
    return text.split("\n\n").filter(Boolean).map((line) => (line === "data: [DONE]" ? "[DONE]" : JSON.parse(line.slice(6))))
}

const servers = [
    { name: "Node", ready: existsSync(`${root}servers/node/node_modules/openai`), command: "node", args: ["servers/node/server.js"], port: 8711 },
    { name: "Python", ready: spawnSync(python, ["-c", "import fastapi, uvicorn, openai, anthropic"]).status === 0, command: python, args: ["servers/python/server.py"], port: 8721 }
]

for (const server of servers) {
    describe(`${server.name} server`, { skip: !server.ready && `${server.name} packages are not installed` }, () => {
        const children = []
        const run = async (port, settings) => {
            const child = await start(server, port, settings)
            children.push(child)
            return child
        }
        after(() => children.forEach((child) => child.kill()))

        test("uses free Ollama by default, and streams its answer in the chat's format", async () => {
            const port = server.port
            await run(port, { OLLAMA_URL: `http://127.0.0.1:${fakes.ollama.address().port}/v1` })
            assert.deepEqual(await events(await ask(port)), [{ text: "Hello" }, { text: " there!" }, "[DONE]"])
            const sent = received.ollama.at(-1)
            assert.equal(sent.model, "llama3.2")
            assert.equal(sent.messages[0].role, "system")
            assert.deepEqual(sent.messages.at(-1), { role: "user", content: "Hi" })
        })

        test("uses Claude when AI=claude", async () => {
            const port = server.port + 1
            await run(port, { AI: "claude", ANTHROPIC_API_KEY: "test", ANTHROPIC_BASE_URL: `http://127.0.0.1:${fakes.claude.address().port}` })
            assert.deepEqual(await events(await ask(port)), [{ text: "Hello" }, { text: " there!" }, "[DONE]"])
            const sent = received.claude.at(-1)
            assert.equal(sent.model, "claude-opus-5-5")
            assert.equal(sent.fallbacks, undefined)
        })

        test("when Ollama is not running, the chat gets a short message and the server window says what to do", async () => {
            const port = server.port + 2
            const child = await run(port, { OLLAMA_URL: "http://127.0.0.1:9/v1" }) // nothing listens on port 9
            const answer = await events(await ask(port))
            assert.match(answer[0].error, /Check the server window/)
            assert.equal(answer.at(-1), "[DONE]")
            await new Promise((resolve) => setTimeout(resolve, 200))
            assert.match(child.output(), /Is Ollama running\?/)
        })

        test("refuses a request that is not a conversation", async () => {
            for (const body of ["not json", "{}", JSON.stringify({ messages: [{ role: "assistant", content: "x" }] })]) {
                const response = await fetch(`http://127.0.0.1:${server.port}/api/chat`, { method: "POST", headers: { "content-type": "application/json" }, body })
                assert.equal(response.status, 400, body)
            }
        })

        test("shows the demo page", async () => {
            assert.match(await (await fetch(`http://127.0.0.1:${server.port}/`)).text(), /<agentic-chat/)
        })
    })
}
