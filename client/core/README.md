# Core

The conversation logic of a chat, in plain JavaScript with no dependencies and no framework. Every interface in this repository draws from it: the web component, the React components, and any view you write yourself. The Node server uses part of it too.

It runs as is, with no build step, in any modern browser and in Node 20 or later. The types are written as JSDoc comments, so editors still autocomplete and the TypeScript checker still catches mistakes.

## What is in it

| File | What it does |
|---|---|
| [`protocol.js`](protocol.js) | The protocol's shapes as JSDoc types: messages, parts, events, inputs, `ChatConfig`. Read with [`protocol/README.md`](../../protocol/README.md). |
| [`conversation.js`](conversation.js) | Pure functions: what an event does to a message (`applyEvent`), starting and ending a reply, and checking events from a server (`toEvent`). |
| [`stream.js`](stream.js) | Reading a streamed HTTP response as events, in either [wire framing](../../docs/concepts/wire-framing.md). |
| [`transports.js`](transports.js) | `httpTransport` (talks to a server) and `scriptedTransport` (answers from a script, for demos and tests). |
| [`chat.js`](chat.js) | `createChat`: the conversation plus the actions a person can take, as a small store any view can subscribe to. |
| [`guards.js`](guards.js) | `phraseGuard`: a check in the page that can show a notice before the server answers. See [guards and notices](../../docs/concepts/guards-and-notices.md). |
| [`index.js`](index.js) | Everything above, from one import. |

## How it fits together

```
 your view  ──actions──►  createChat  ──request──►  transport  ──HTTP──►  server
     ▲                       │                          │
     └──── subscribe ◄── new state ◄── applyEvent ◄── events
```

The view never talks to the network. It calls actions (`send`, `approve`, `stop`, `retry`, `reset`), and redraws when the chat tells it the state changed.

## Use it

A complete chat in a few lines of plain JavaScript, drawing as plain text:

```html
<div id="log"></div>
<form id="form"><input id="text" /><button>Send</button></form>

<script type="module">
    import { createChat, httpTransport } from "./core/index.js"

    const chat = createChat({ transport: httpTransport({ url: "/chat" }) })

    chat.subscribe(() => {
        const { messages, busy } = chat.getState()
        document.getElementById("log").textContent = messages
            .map((m) => `${m.role}: ${m.parts.map((p) => p.text ?? `[${p.type}]`).join("")}`)
            .join("\n")
    })

    document.getElementById("form").addEventListener("submit", (event) => {
        event.preventDefault()
        if (chat.send(document.getElementById("text").value)) document.getElementById("text").value = ""
    })
</script>
```

The chat's API:

| Member | What it does |
|---|---|
| `getState()` | `{ messages, busy }`. `busy` is true while an answer is arriving. |
| `subscribe(listener)` | Calls `listener` after every change. Returns a function that unsubscribes. |
| `send(text)` | Sends a message. Returns `false` (and does nothing) if the text is empty, an answer is running, or a tool call is waiting for approval. |
| `approve(toolCallId, approved)` | Answers an approval request. |
| `stop()` | Stops the answer that is arriving. What arrived so far stays. |
| `retry()` | Asks again after an answer failed or was stopped. |
| `reset()` | Clears the conversation. |

### Without a server

```js
import { createChat, scriptedTransport } from "./core/index.js"

const chat = createChat({
    transport: scriptedTransport({
        rules: [{ when: ["hello"], events: [{ type: "text.delta", text: "Hi there!" }] }],
        fallback: [{ type: "text.delta", text: "I only know hello." }]
    })
})
```

A rule's `events` are protocol events, played back as a server would stream them. [`examples/presets.js`](../../examples/presets.js) has full scripts, including tool calls and approvals.

### Your own transport

A transport is any object with a `send` method that returns the answer's events. To call an API that does not speak this protocol, write one that translates:

```js
const transport = {
    async *send({ messages, input, signal }) {
        const response = await fetch("/my-api", { method: "POST", body: JSON.stringify({ q: input.text }), signal })
        const { answer } = await response.json()
        yield { type: "text.delta", text: answer }
        yield { type: "done" }
    }
}
```

Throwing means the answer failed; the chat shows an error with a retry button.

## Copy it

Copy this folder into your project, under any name. It needs nothing installed. Keep the files together: they import one another by relative path.

## Try this

- Read [`conversation.js`](conversation.js) next to the [event table](../../protocol/README.md#events-how-an-answer-arrives): the `applyEvent` switch and the table say the same thing.
- Run the tests (`pnpm test client/core`), then break a rule in `applyEvent` and watch which [protocol example](../../protocol/examples/) catches it.
