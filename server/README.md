# Servers

A chat server does three things: it checks each request, runs the [agent loop](../docs/concepts/the-agent-loop.md) with a model and some tools, and streams the answer back as [protocol](../protocol/README.md) events. Two complete servers are here, doing exactly the same thing in two languages:

- [`python/`](python/README.md): Python 3.11 or later, with FastAPI, Flask, or only the standard library
- [`node/`](node/README.md): Node 20 or later, with only the built-in `http` module

Each can answer with Claude, with any OpenAI-compatible API (OpenAI, Ollama, LM Studio, vLLM, OpenRouter and more), or with a pretend "scripted" model that needs no key, for trying things out.

They are interchangeable: every interface in [`client/`](../client/) works with either. Pick the language you know, or the one your other code is in.

## The shape of both

| Piece | Python | Node |
|---|---|---|
| The protocol: checking requests, building events, framing | `agentic_protocol.py` | `agentic-protocol.js` |
| The agent loop and input checks | `agent.py` | `agent.js` |
| Example tools | `tools.py` | `tools.js` |
| Model adapters | `adapters/` | `adapters/` |
| A runnable server | `examples/` | `server.js` |

## Running one alongside a demo

1. Start a server on port 8000 (see its README).
2. Run `pnpm dev` at the repository root.
3. Open a demo with `?endpoint=http://localhost:8000/chat` added to its address.

The servers allow `http://localhost:5173` (where `pnpm dev` serves the demos) to call them from a browser. To allow your own site, set `AGENTIC_ALLOWED_ORIGINS`. This is **CORS**: browsers only let a page call a server on another origin (another scheme, host or port) when that server says the page may.
