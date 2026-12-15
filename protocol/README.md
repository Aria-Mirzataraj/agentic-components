# The protocol

Every piece of this repository speaks one small protocol: a chat interface sends what the person did, and a server streams back the answer as a series of events. The protocol has no code in it. It is this page, a JSON Schema ([`schema.json`](schema.json)), and a folder of [examples](examples/) that every implementation is tested against.

That is what makes the pieces interchangeable. The web component, the React components, the Python server, the Node server and the WordPress plugin share no code with one another; they share this contract. A server written in Go or Ruby that follows it works with every interface here, and an interface written in Vue or Swift works with every server.

## One exchange

```mermaid
sequenceDiagram
    participant Page as Chat interface
    participant Server
    participant Model as Model provider
    Page->>Server: POST /chat { messages, input }
    Server->>Model: the conversation, in the provider's format
    Model-->>Server: streamed answer
    Server-->>Page: text.delta "It is"
    Server-->>Page: text.delta " 14:05."
    Server-->>Page: done
```

The interface sends the whole conversation every time, and the server keeps nothing between requests. Why that is a good trade is explained in [stateless conversations](../docs/concepts/stateless-conversations.md).

## The request

`POST /chat` with a JSON body:

```json
{
    "messages": [
        { "id": "m1", "role": "user", "parts": [{ "type": "text", "text": "What time is it?" }] },
        { "id": "m2", "role": "assistant", "parts": [{ "type": "text", "text": "It is 14:05." }] }
    ],
    "input": { "type": "text", "text": "And in Tokyo?" }
}
```

- **`messages`** is the conversation so far, oldest first. Each message has an `id`, a `role` (`user` or `assistant`) and a list of `parts`.
- **`input`** is the one new thing the person did. There are two kinds:

| Input | Meaning |
|---|---|
| `{ "type": "text", "text": "..." }` | The person sent a message. |
| `{ "type": "approval", "tool_call_id": "...", "approved": true }` | The person allowed (or refused) a tool call the server asked about. The last message is the assistant message holding that call. |

A server answers a request it cannot accept with HTTP 400 and `{ "error": "what is wrong" }`.

## Parts: what a message is made of

A message is not one string but an ordered list of parts, because an agent's answer is more than text: it thinks, uses tools, cites sources and warns. Each kind of part has its own look in the interface.

| Part | Fields | What it shows |
|---|---|---|
| `text` | `text` | Answer text, in Markdown. |
| `reasoning` | `text` | What the model shows of its thinking, usually collapsed. |
| `tool_call` | `id`, `name`, `input`, `status`, `output`, `approval_reason` | A tool the assistant used, with what went in and what came out. `status` is `running`, `awaiting_approval`, `done`, `error` or `denied`. |
| `citation` | `title`, `detail`, `url` | A source the answer draws on. |
| `notice` | `level`, `title`, `body`, `actions` | Something the person must not miss, set apart from the answer. `level` is `info`, `warning` or `urgent`; `actions` are links such as phone numbers. |
| `suggestions` | `items` | Follow-up messages the person can send with one click. |
| `error` | `message` | The answer failed. Shown in place, with a way to try again. |

A message can also carry **`state`**: opaque data the server asked the client to keep and send back unchanged. The client never reads it. Servers use it to remember provider-specific details without storing anything themselves (see [stateless conversations](../docs/concepts/stateless-conversations.md)).

## Events: how an answer arrives

The server's response is a stream of events. Each event changes the reply being built, by these rules:

| Event | What it does to the reply |
|---|---|
| `{ "type": "text.delta", "text": "..." }` | Appends to the last part if it is `text`; otherwise starts a new `text` part. |
| `{ "type": "reasoning.delta", "text": "..." }` | The same, for `reasoning`. |
| `{ "type": "tool.call", "id", "name", "input" }` | Adds a `tool_call` part with status `running`. |
| `{ "type": "approval.request", "tool_call_id", "reason" }` | Sets that call's status to `awaiting_approval`. The server then ends the stream. |
| `{ "type": "tool.result", "tool_call_id", "output", "is_error" }` | Sets that call's `output`, and its status to `done` or `error` (a `denied` call stays `denied`). |
| `{ "type": "citation", "title", "detail", "url" }` | Adds a `citation` part. |
| `{ "type": "notice", "level", "title", "body", "actions" }` | Adds a `notice` part. |
| `{ "type": "suggestions", "items": [...] }` | Sets the `suggestions` part, replacing an earlier one. |
| `{ "type": "state", "data": ... }` | Sets the message's opaque `state`. |
| `{ "type": "error", "message": "..." }` | Adds an `error` part; the reply ends with status `error`. |
| `{ "type": "done" }` | The answer is complete. Always the last event. |

The same table is written as code twice, once in JavaScript and once in Python, and the examples keep the two in agreement:

- [`client/core/conversation.js`](../client/core/conversation.js) (`applyEvent`), used by the browser and by the Node server
- [`server/python/agentic_protocol.py`](../server/python/agentic_protocol.py) (`apply_event`)

Why text after a tool call becomes a new part: the screen then shows things in the order they happened, "Let me check" above the tool call and "It is 14:05" below it.

## Four rules that keep it working

1. **Ignore events you do not know.** A client that meets `{"type": "usage", ...}` skips it. This is what lets a newer server add events without breaking older clients ([example 08](examples/08-unknown-event.json)).
2. **`done` comes last, always.** A stream can be cut off by a network fault, and a cut-off answer looks just like a finished one unless the end is marked. A stream that ends without `done` was cut off, and the client says so ([example 09](examples/09-cut-off.json)).
3. **Approvals end the stream.** When a tool needs a person's go-ahead, the server sends `approval.request` and stops. The person's answer arrives later as a new request with an `approval` input, and the same assistant message continues ([examples 03 to 05](examples/)).
4. **Send `state` back untouched.** Clients store it and return it; they never read or change it.

## Wire framing

Events are JSON objects. How they are separated on the wire is the framing, and a server may use either:

- **NDJSON** (`Content-Type: application/x-ndjson`): one JSON object per line.
- **SSE** (`Content-Type: text/event-stream`): each event on a `data:` line, followed by a blank line.

Clients send `Accept: text/event-stream, application/x-ndjson` and read whichever comes back. The servers here choose SSE when the client accepts it. [Wire framing](../docs/concepts/wire-framing.md) explains the difference and why it matters.

## Endpoints

| Endpoint | Required | Returns |
|---|---|---|
| `POST /chat` | Yes | The event stream described above. |
| `GET /chat/config` | No | A `ChatConfig` (see the schema): the title, welcome text and suggestions the server wants its clients to show. |
| `GET /health` | No | `{ "ok": true }`, for uptime checks. |

The path is up to you; `/chat` is only the convention used here.

## Try it with curl

Start any server from [`server/`](../server/), then:

```bash
curl -N localhost:8000/chat -H 'content-type: application/json' -H 'accept: application/x-ndjson' \
     -d '{"messages": [], "input": {"type": "text", "text": "What time is it?"}}'
```

`-N` tells curl to print each piece as it arrives instead of waiting for the end, so you can watch the stream.

## The examples

Each file in [`examples/`](examples/) is one exchange: a `request`, the `events` the server sent back, and the `result`, the message a correct client ends up with. They are the protocol's tests. When you write a client or a server in another language, replay them first.

| Example | Shows |
|---|---|
| [01-plain-answer](examples/01-plain-answer.json) | Text in pieces, a citation, suggestions |
| [02-tool-call](examples/02-tool-call.json) | A tool call between two pieces of text, and `state` |
| [03-approval-request](examples/03-approval-request.json) | A tool that waits for a person |
| [04-approval-granted](examples/04-approval-granted.json) | The person approves; the same message continues |
| [05-approval-denied](examples/05-approval-denied.json) | The person refuses; the call stays `denied` |
| [06-error](examples/06-error.json) | A failure part way through |
| [07-reasoning-and-notice](examples/07-reasoning-and-notice.json) | Reasoning, and a notice set apart from the answer |
| [08-unknown-event](examples/08-unknown-event.json) | An event the client does not know is skipped |
| [09-cut-off](examples/09-cut-off.json) | A stream with no `done` is an error |

## Growing the protocol

To add a kind of part, add an event that creates it (to the schema, to this page, and to each `applyEvent`), add an example, and add a renderer for it in the interfaces you use. Old clients will ignore the new event until they learn it, by rule 1.
