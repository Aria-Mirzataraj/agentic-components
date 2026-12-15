// End-to-end tests for both servers. Each runs as a real process, talking to a fake Anthropic API on this machine,
// so no key is needed and nothing is billed. A server whose packages are not installed is skipped:
//   Node:   cd servers/node && npm install
//   Python: pip install -r servers/python/requirements.txt   (set PYTHON to choose the interpreter)
import assert from "node:assert/strict"
import { spawn, spawnSync } from "node:child_process"
import { existsSync } from "node:fs"
import { createServer } from "node:http"
import { after, before, describe, test } from "node:test"

const root = new URL("../", import.meta.url).pathname
const python = process.env.PYTHON ?? "python3"

/** A fake Anthropic Messages API that streams "Hello there!" in two pieces, and records what it was sent. */
const received = []
const fake = createServer(async (request, response) => {
    let body = ""
    for await (const chunk of request) body += chunk
    received.push(JSON.parse(body))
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
    response.writeHead(200, { "content-type": "text/event-stream" })
    response.end(events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(""))
})

before(() => new Promise((resolve) => fake.listen(0, "127.0.0.1", resolve)))
after(() => fake.close())

/** Starts a server process and resolves once it is listening. */
function start(command, args, port) {
    const child = spawn(command, args, {
        cwd: root,
        env: { ...process.env, PORT: String(port), ANTHROPIC_API_KEY: "test", ANTHROPIC_BASE_URL: `http://127.0.0.1:${fake.address().port}` },
        stdio: ["ignore", "pipe", "pipe"]
    })
    return new Promise((resolve, reject) => {
        const poll = setInterval(async () => {
            try {
                await fetch(`http://127.0.0.1:${port}/`)
                clearInterval(poll)
                resolve(child)
            } catch {}
        }, 100)
        child.on("exit", (code) => (clearInterval(poll), reject(new Error(`${command} exited with ${code}`))))
    })
}

const servers = [
    { name: "Node", ready: existsSync(`${root}servers/node/node_modules/@anthropic-ai/sdk`), command: "node", args: ["servers/node/server.js"], port: 8711 },
    {
        name: "Python",
        ready: spawnSync(python, ["-c", "import fastapi, uvicorn, anthropic"]).status === 0,
        command: python,
        args: ["servers/python/server.py"],
        port: 8712
    }
]

for (const server of servers) {
    describe(`${server.name} server`, { skip: !server.ready && `${server.name} packages are not installed` }, () => {
        let child
        const url = `http://127.0.0.1:${server.port}`
        before(async () => (child = await start(server.command, server.args, server.port)))
        after(() => child?.kill())

        test("streams the answer in the chat's format", async () => {
            const response = await fetch(`${url}/api/chat`, {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ messages: [{ role: "user", content: "Hi" }] })
            })
            assert.equal(response.headers.get("content-type").split(";")[0], "text/event-stream")
            assert.equal(await response.text(), 'data: {"text": "Hello"}\n\ndata: {"text": " there!"}\n\ndata: [DONE]\n\n'.replaceAll('": "', server.name === "Node" ? '":"' : '": "'))
            const sent = received.at(-1)
            assert.equal(sent.model, "claude-opus-5-5")
            assert.deepEqual(sent.messages, [{ role: "user", content: "Hi" }])
            assert.equal(sent.fallbacks, undefined)
        })

        test("refuses a request that is not a conversation", async () => {
            for (const body of ["not json", "{}", JSON.stringify({ messages: [{ role: "assistant", content: "x" }] })]) {
                const response = await fetch(`${url}/api/chat`, { method: "POST", headers: { "content-type": "application/json" }, body })
                assert.equal(response.status, 400, body)
            }
        })

        test("serves the demo page", async () => {
            const page = await (await fetch(`${url}/`)).text()
            assert.match(page, /<agentic-chat/)
        })
    })
}
