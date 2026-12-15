# Node server

A chat server for Node 20 or later, using only Node's built-in `http` module. It is the [Python server](../python/README.md) written again in JavaScript: the same loop, the same adapters, the same behaviour, so the two READMEs read alike on purpose.

## Run it

From the repository root:

```bash
node server/node/server.js
```

That starts the server on <http://localhost:8000/chat> with the scripted model: no key and nothing billed. Ask it the time, or say `note: buy milk`.

With a real model:

```bash
npm install @anthropic-ai/sdk
```

```bash
AGENTIC_MODEL=anthropic node server/node/server.js
```

For Claude, sign in once with `ant auth login`, or set `ANTHROPIC_API_KEY`. For an OpenAI-compatible API, `npm install openai` and set `AGENTIC_MODEL=openai` and `AGENTIC_OPENAI_MODEL` (plus `AGENTIC_OPENAI_BASE_URL` for anything other than OpenAI). The settings are listed at the top of [`server.js`](server.js).

## The files

| File | What it is |
|---|---|
| [`agentic-protocol.js`](agentic-protocol.js) | `parseRequest`, event builders, the two framings and `streamEvents`. What an event *does* comes from the browser's own [`conversation.js`](../../client/core/conversation.js), so client and server cannot disagree. |
| [`agent.js`](agent.js) | The agent loop (`runAgent`) and the tool-argument check. |
| [`tools.js`](tools.js) | Two example tools, one of which needs approval. |
| [`adapters/anthropic.js`](adapters/anthropic.js) | Claude, through `@anthropic-ai/sdk`. |
| [`adapters/openai-compatible.js`](adapters/openai-compatible.js) | Any OpenAI-compatible API, through `openai`. |
| [`adapters/scripted.js`](adapters/scripted.js) | A pretend model for trying the loop offline. |
| [`server.js`](server.js) | The HTTP server: CORS, `/chat`, `/chat/config`, `/health`. |
| `*.test.js` | Tests. [`server.test.js`](server.test.js) runs the browser's chat against this server over real HTTP, approvals included. |

## In Express, Fastify or Hono

The handler is the same few lines anywhere:

```js
const body = parseRequest(await readBody(request))            // throws ProtocolError → answer 400
const framing = chooseFraming(request.headers.accept)
response.writeHead(200, { "content-type": framing.mediaType, ...STREAM_HEADERS })
for await (const chunk of streamEvents(runAgent(body, model, tools), framing)) response.write(chunk)
response.end()
```

## Copy it

Copy this folder, and [`client/core/conversation.js`](../../client/core/conversation.js) with it (it has no dependencies). If you put them in different places, fix the one import at the top of `agentic-protocol.js`. Install only the SDK of the adapter you use.

The files are ES modules (`import`/`export`), so the `package.json` that contains them needs `"type": "module"`.

## Test it

```bash
pnpm test server/node
```

The adapter tests run the real SDKs against a fake network, so nothing is sent anywhere and nothing is billed.
