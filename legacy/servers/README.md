# Chat servers

The server connects the chat to an AI. It's what makes the chat smart.

**To set one up, follow step 3 of the [step-by-step guide](../README.md#step-3-give-it-a-real-ai-brain-free-about-15-minutes).** To connect it to Ollama and test each piece along the way, follow [Connect the chat to Ollama, step by step](../connect-to-ollama.md).

There are two servers here. They do exactly the same thing, so you only need one:

| | Folder | Start it with |
|---|---|---|
| **Python** (used in the guide) | [`python/`](python/) | `python server.py` |
| **Node.js** (if you prefer JavaScript) | [`node/`](node/) | `npm install`, then `npm start` |

Each server is a single file ([`server.py`](python/server.py) or [`server.js`](node/server.js)) with comments explaining every part. The settings are at the top:

- **`AI`**: which AI answers: `ollama` (free, on your computer; the default), `claude` or `openai` (paid, need an API key).
- **`MODEL`**: which AI brain to use. Leave it empty for the usual one.
- **`SYSTEM_PROMPT`**: the AI's personality and instructions.
- **`OLLAMA_URL`**: where Ollama's API is. Defaults to `http://localhost:11434/v1`; change it if Ollama runs on another computer.
- **`ALLOWED_ORIGINS`**: the addresses of pages served from somewhere else that may use this server (CORS).
- **`PORT`**: the port the server listens on. Defaults to `8000`.

You can also set them without editing the file, by typing them in the terminal before you start the server (see [more options](../README.md#more-options) in the guide).

**Why do you need a server at all?** Paid AIs need a secret key, and anything in a web page can be seen by anyone. So the key stays on the server, and the web page talks to the server. With Ollama, the server talks to the AI running on your own computer.
