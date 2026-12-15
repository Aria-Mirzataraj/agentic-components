# Servers

The chat needs a server to answer its messages: the server receives the conversation, asks an AI model, and streams the answer back. Here are two ready-made servers that do exactly the same thing. Pick the language you know:

| | Run it with | Read |
|---|---|---|
| **Python** | `python server.py` | [python/README.md](python/README.md) |
| **Node.js** | `npm start` | [node/README.md](node/README.md) |

Each is a single file you can read top to bottom in a few minutes. Both work with **Claude** (Anthropic) and with **any OpenAI-compatible API**: OpenAI, or a model running on your own computer with Ollama or LM Studio.

Both also serve the demo page from [`../chat`](../chat/), so after starting one you can open <http://localhost:8000> and chat with a real model straight away.

Why do you need a server at all? Calling an AI model needs a secret API key. Anything in a web page can be read by anyone who opens it, so the key must stay on a server, and the page talks to the server instead.
