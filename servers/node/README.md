# Node.js server

A chat server in one file, [`server.js`](server.js), using only Node's built-in web server. Needs Node.js 20 or later.

## Run it

```bash
cd servers/node
npm install
```

Give it your Anthropic API key (create one at [console.anthropic.com](https://console.anthropic.com)):

```bash
export ANTHROPIC_API_KEY=your-key-here
```

(On Windows PowerShell: `$env:ANTHROPIC_API_KEY="your-key-here"`.)

```bash
npm start
```

Open <http://localhost:8000> and click the chat button.

## Use another model

Everything is set with environment variables, so you never have to put a key in the code:

| Variable | Meaning | Default |
|---|---|---|
| `PROVIDER` | `anthropic` or `openai` | `anthropic` |
| `MODEL` | Which model to use | `claude-opus-5-5` for `anthropic`; required for `openai` |
| `ANTHROPIC_API_KEY` | Your Anthropic key | |
| `OPENAI_API_KEY` | Your OpenAI key (or any value, for a local model) | |
| `OPENAI_BASE_URL` | The address of another OpenAI-compatible API | OpenAI's own |
| `ALLOWED_ORIGINS` | Other websites allowed to use this server (see below) | none |
| `PORT` | The port to listen on | `8000` |

For example, OpenAI:

```bash
PROVIDER=openai MODEL=name-of-the-model OPENAI_API_KEY=your-key npm start
```

Or a free model on your own computer with [Ollama](https://ollama.com) (after `ollama pull llama3.2`):

```bash
PROVIDER=openai MODEL=llama3.2 OPENAI_BASE_URL=http://localhost:11434/v1 OPENAI_API_KEY=ollama npm start
```

## Change what the assistant does

Edit `SYSTEM_PROMPT` near the top of `server.js`. It is what the model is told before every conversation: its job, its tone, what it should and shouldn't talk about.

## Use it from your own website

When your website and this server are on different addresses (say `https://my-site.com` and `https://chat.my-site.com`), the browser will only let the page call the server if the server allows it. This is called **CORS**. List your site:

```bash
ALLOWED_ORIGINS=https://my-site.com npm start
```

and point the chat at the server: `<agentic-chat endpoint="https://chat.my-site.com/api/chat">`.

## How it works

Read [`server.js`](server.js) from top to bottom:

1. **Settings** from environment variables.
2. **Talking to the model.** `askAnthropic` and `askOpenAI` each send the conversation to a provider and *yield* the answer piece by piece as it arrives. To support another provider, add one more function like them.
3. **`answer`** writes those pieces in the chat's format: `data: {"text": "..."}` lines, ending with `data: [DONE]`.
4. **`clean`** checks the request. Anyone can send anything to a server, so it accepts only a list of messages with the right roles, and limits their length, because every answer costs money.
5. **The web server**: one route, `POST /api/chat`, plus the demo page.

Using Express? The route is the same: check the body with `clean`, set the three headers, and call `answer(messages, response)`.
