# Agentic Components

Ready-to-use pieces for adding AI chat to your own projects. Each piece is a folder you copy into your project; there is nothing to install or set up first. MIT licensed.

![A web page with the chat open](chat/screenshots/page.png)

## What's here

| Folder | What it is | Start with |
|---|---|---|
| [`chat/`](chat/) | **The chat.** One JavaScript file. Add it to any web page and a chat button appears in the bottom-right corner. | [chat/README.md](chat/README.md) |
| [`servers/`](servers/) | **A server for the chat**, in Python or Node.js. It receives the messages and asks an AI model (Claude, OpenAI, or a model on your own computer). | [servers/README.md](servers/README.md) |
| [`wordpress/`](wordpress/) | **A WordPress plugin.** The chat on a WordPress site, with no other server needed. | [wordpress/README.md](wordpress/README.md) |

## Quick start

**See it:** double-click [`chat/index.html`](chat/index.html). The chat opens in demo mode, which needs no server and no key.

**Talk to a real model:** start the Python server and open <http://localhost:8000>:

```bash
cd servers/python
pip install -r requirements.txt
export ANTHROPIC_API_KEY=your-key-here
python server.py
```

**Put it on your own website:** copy [`chat/agentic-chat.js`](chat/agentic-chat.js) next to your page and add:

```html
<script src="agentic-chat.js" defer></script>
<agentic-chat endpoint="/api/chat" name="Ask me anything"></agentic-chat>
```

## How the pieces fit

```
 your web page                    your server                       AI model
┌─────────────────┐  messages   ┌──────────────────┐  messages   ┌────────────┐
│ <agentic-chat>  │ ──────────► │ servers/python   │ ──────────► │ Claude,    │
│ (chat/)         │ ◄────────── │ or servers/node  │ ◄────────── │ OpenAI, …  │
└─────────────────┘   answer,   └──────────────────┘   answer    └────────────┘
                      piece by piece                 (holds the API key)
```

The page never sees your API key: only the server has it. The chat sends the whole conversation each time, and the server streams the answer back as it is written, so it appears word by word. The exact format is a few lines, described in [chat/README.md](chat/README.md#what-the-server-must-do), so you can also connect the chat to a server you write yourself, in any language.

## For maintainers

`npm test` runs the tests in [`tests/`](tests/): the chat's Markdown and stream reading, both servers end to end against a fake model API (no key needed, nothing billed), and the WordPress plugin. Install each server's packages first, or its tests are skipped.
