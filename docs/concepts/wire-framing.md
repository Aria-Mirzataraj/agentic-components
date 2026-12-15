# Wire framing

Events are JSON objects. **Framing** is how they are separated from one another on the wire, so the reader knows where one ends and the next begins. It is a small detail with real consequences, because HTTP itself has no idea what an "event" is: it just delivers bytes, in chunks of whatever size the network chooses.

## The two framings

**NDJSON** (newline-delimited JSON, `Content-Type: application/x-ndjson`) puts one object on each line:

```
{"type":"text.delta","text":"Hel"}
{"type":"text.delta","text":"lo"}
{"type":"done"}
```

**SSE** (Server-Sent Events, `Content-Type: text/event-stream`) is a web standard. Each event is a `data:` line followed by a blank line:

```
data: {"type":"text.delta","text":"Hel"}

data: {"type":"text.delta","text":"lo"}

data: {"type":"done"}

```

The events are identical; only the separators differ. Reading either takes about fifteen lines of code: see `parseNdjson` and `parseSse` in [`client/core/stream.js`](../../client/core/stream.js).

## Chunks do not respect lines

The network might deliver `{"type":"text.de` in one chunk and `lta","text":"Hel"}\n` in the next. A reader that parsed each chunk on its own would fail on the first half. So both readers **buffer**: they keep the unfinished end of each chunk and only parse a line once its newline has arrived. This is the most common bug in hand-written streaming code, and the tests in [`client/core/stream.test.js`](../../client/core/stream.test.js) split their input mid-line on purpose to catch it.

## Why it matters which one

On your own machine, both work the same. In production, a response often passes through proxies, load balancers or a hosting company's web server before it reaches the browser, and some of them **buffer**: they hold the whole response back until it is complete, then send it at once. The person sees nothing for a minute, then the whole answer appears, and streaming has achieved nothing.

- **SSE** is a well-known streaming format, and much infrastructure recognises `text/event-stream` and passes it through as it arrives. It is also what most model providers stream in.
- **NDJSON** is simpler to read by eye and with `curl`, and works just as well wherever nothing buffers.

The servers here send SSE when the client accepts it, and also send two headers that ask intermediaries not to buffer: `Cache-Control: no-cache` and `X-Accel-Buffering: no` (which nginx honours). If answers still arrive all at once in production, buffering somewhere between the server and the browser is the first thing to suspect.

## Who chooses

The client says what it can read, and the server picks, as with any HTTP content negotiation:

```
request:   Accept: text/event-stream, application/x-ndjson
response:  Content-Type: text/event-stream
```

The client then reads by the `Content-Type` it actually got (`readEvents` in [`client/core/stream.js`](../../client/core/stream.js)). A server can support just one framing and every client here will still work.

## Why not the browser's EventSource?

Browsers have a built-in SSE reader, `EventSource`, but it can only make GET requests with no body. A chat must POST the conversation, so the clients here use `fetch` and read the body themselves, which also lets them read NDJSON and cancel an answer with an `AbortSignal`.
