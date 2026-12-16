# Connect a real AI

Your chat from the [first guide](../react/README.md) answers with replies you wrote. In this guide a real AI answers instead. It takes about 10 minutes, and the first AI you connect is free and runs on your own computer.

## Why there is a server

To use an AI service you send it an **API key**: a long password that identifies you, and that the service bills when it is used.

Your React app runs in your visitors' browsers, and anyone can read all of it by opening the browser's developer tools. A key placed there is a key given to everyone. So the key lives in a second, small program that runs on a computer you control: a **server**. The browser asks your server, your server adds the key and asks the AI, and the answer travels back the same way.

```
 your React app   --->   your server   --->   the AI
  (no key here)           (key here)
```

Ollama, the free AI below, has no key at all. You still go through the server, so that switching to a paid AI later is a one-word change.

## Step 1: Copy the files

Copy the `server` and `providers` folders into your project, next to `src` (not inside it):

```
my-chat/
    src/
    server/
        server.ts
    providers/
        shared.ts  ollama.ts  openai.ts  claude.ts  gemini.ts
```

## Step 2: Get a free AI

Install [Ollama](https://ollama.com/download) and open it. Then download a model, which is the AI's "brain". In a terminal:

```bash
ollama pull llama3.2
```

It is about 2 GB, so give it a few minutes.

## Step 3: Start the server

In a **second** terminal (leave `npm run dev` running in the first), from your project folder:

```bash
node server/server.ts
```

It prints `Chat server ready at http://localhost:8000/chat, answering with ollama.` There is nothing to install: the server uses only what comes with Node. You need Node 22.18 or newer, which you can check with `node --version`.

## Step 4: Point the chat at it

In `src/App.tsx`, the only thing that changes is `reply`:

```tsx
import { Chat } from "./chat/Chat"
import { serverReply } from "./chat/serverReply"

export default function App() {
    return (
        <main className="mx-auto h-screen max-w-xl p-6">
            <Chat reply={serverReply("http://localhost:8000/chat")} className="h-full" />
        </main>
    )
}
```

Ask it something. A real AI answers, word by word.

`serverReply` is a ready-made `reply` function. It sends the conversation to the address you give it and passes the answer back as it arrives. It is [under 30 lines](../react/serverReply.ts), and worth a read.

## Step 5: Switch to a different AI

The server's settings are read from **environment variables**: named values you set in the terminal just before a command. `AI` picks the provider, and each paid provider needs its key under a specific name:

| `AI=` | Key it needs | Where to get the key |
|---|---|---|
| `ollama` | none | |
| `openai` | `OPENAI_API_KEY` | [platform.openai.com](https://platform.openai.com/api-keys) |
| `claude` | `ANTHROPIC_API_KEY` | [platform.claude.com](https://platform.claude.com/settings/keys) |
| `gemini` | `GEMINI_API_KEY` | [aistudio.google.com](https://aistudio.google.com/apikey) |

Paid providers charge for every answer, usually a fraction of a cent. Most ask you to add some credit first.

The tidy way to set these is a file. Create a file called `.env` in your project folder:

```
AI=claude
ANTHROPIC_API_KEY=paste-your-key-here
```

Stop the server (click its terminal and press <kbd>Ctrl</kbd> + <kbd>C</kbd>) and start it again, telling Node to read the file:

```bash
node --env-file=.env server/server.ts
```

Your React code didn't change. The chat has a different AI behind it, and has no idea.

> **Keep `.env` out of Git.** Add a line saying `.env` to your `.gitignore` file before you commit. A key pushed to GitHub is found by bots within minutes.

## All the settings

| Name | What it does | If you leave it out |
|---|---|---|
| `AI` | Which provider answers: `ollama`, `openai`, `claude` or `gemini`. | `ollama` |
| `MODEL` | Which of that provider's models to use. | A sensible one for each provider |
| `SYSTEM_PROMPT` | The AI's instructions. When set, it replaces any system message sent by the browser, so visitors can't swap in their own. | The conversation is passed on as it arrives |
| `ALLOWED_ORIGIN` | The address of your React app. Browsers only let a page call a server that names it. | `http://localhost:5173`, where Vite runs |
| `PORT` | The port the server listens on. | `8000` |
| `OPENAI_BASE_URL` | For services that copy OpenAI's format, such as Groq or OpenRouter: their address, used with `AI=openai`. | OpenAI itself |
| `OLLAMA_URL` | Where Ollama is running. | `http://localhost:11434` |

## Something not working?

| What you see | What to do |
|---|---|
| The chat says **"The AI could not answer"** | Look at the server's terminal. The provider's real explanation is printed there: a wrong key, an unknown model, no credit. |
| The chat says **"Failed to fetch"** | The server isn't running, or your app isn't at `http://localhost:5173`. If Vite printed a different address, set `ALLOWED_ORIGIN` to it. |
| The server's terminal says **`fetch failed`** with `AI=ollama` | Ollama isn't running. Open the Ollama app. |
| The server's terminal says **model not found** | With Ollama, run `ollama pull llama3.2`. With other providers, model names change often: set `MODEL` to one from their current list. |
| **`Unknown file extension ".ts"`** | Your Node is older than 22.18. Install the current one from [nodejs.org](https://nodejs.org). |

## What the server expects and returns

Your server has its own tiny API. You only need this to call it from something other than `serverReply`:

```bash
curl http://localhost:8000/chat -d '{"messages": [{"role": "user", "content": "Hi"}]}'
```

The answer comes back as plain text, streamed. There is no JSON to unwrap.

## Before you put it on the internet

This server is built for learning and for small projects. Once it is public, anyone can send it messages, and with a paid provider you pay for each one. At a minimum, set `ALLOWED_ORIGIN` to your real site's address and set a spending limit in your provider's dashboard. A busy site also wants a limit on how many messages each visitor can send.

To see what the server sends to each provider, and why the four differ, read [How AI APIs work](../providers/README.md).
