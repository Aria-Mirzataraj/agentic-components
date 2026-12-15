# Agentic Components

Building blocks for AI chat and agent interfaces, meant to be read, understood and copied into your own projects. There is no package to install and nothing to configure first: every piece is a folder you copy, with a README that says what it does, why it is built that way, and what it needs.

| Light, with a tool call waiting for approval | Dark, React | A safety notice, shown before the server answers |
|---|---|---|
| ![The web component in light mode](docs/images/approval.png) | ![The React components in dark mode](docs/images/react-dark.png) | ![An urgent notice in the clinic example](docs/images/notice.png) |

## The idea

A chat interface and the server behind it only need to agree on one thing: what a request looks like, and what comes back. That agreement is the [**protocol**](protocol/README.md), a short document with a schema and a set of example exchanges. Every piece here speaks it, and none of them depends on another, so you can mix them freely: the plain-HTML chat with the Python server, the React chat with the Node server, a WordPress site with either.

```mermaid
flowchart LR
    subgraph Interfaces
        WC["&lt;agentic-chat&gt;<br/>any web page"]
        R["React components"]
        WP["WordPress plugin"]
    end
    subgraph Servers
        PY["Python<br/>FastAPI · Flask · stdlib"]
        NODE["Node"]
    end
    subgraph Models
        A["Claude"]
        O["OpenAI-compatible APIs<br/>OpenAI · Ollama · vLLM · …"]
    end
    Interfaces <-->|the protocol| Servers
    Servers <--> Models
```

An answer arrives as a stream of small events (text, reasoning, tool calls, approval requests, citations, notices), and each kind gets its own look in the interface. The servers run an **agent loop**: they let the model call tools, check every call before running it, and stop to ask a person before anything that changes the world.

## Start here

1. **See it.** Run the demos, which answer from a script, so they need no server and no key:

    ```bash
    pnpm install
    ```

    ```bash
    pnpm dev
    ```

    Open the address it prints. Try "What time is it?", "Save a note: buy milk" and "test error", and switch to the clinic example and type "I have chest pain".

2. **Connect a real server.** In a second terminal, start the Python server with its offline "scripted" model:

    ```bash
    cd server/python && python -m examples.stdlib_server
    ```

    Then add `?endpoint=http://localhost:8000/chat` to a demo's address. The [server README](server/README.md) shows how to switch to Claude or another model.

3. **Read how it works**, in this order:
    1. [The protocol](protocol/README.md): the contract everything else follows.
    2. [Concepts](docs/concepts/README.md): seven short pages on the ideas behind the code (streaming, framing, statelessness, the agent loop, untrusted input, guards, theming).
    3. The README in each folder you want to use.

## Pick what to copy

| You are building | Copy | Read |
|---|---|---|
| A chat on any web page: static HTML, a CMS, a template | `client/tokens.css`, `client/core/`, `client/web-component/` | [Web component](client/web-component/README.md) |
| A chat in a React app with Tailwind | `client/tokens.css`, `client/core/`, `client/react/` | [React components](client/react/README.md) |
| Your own interface, in any framework | `client/core/` | [Core](client/core/README.md) |
| A chat server in Python | `server/python/` | [Python server](server/python/README.md) |
| A chat server in Node | `server/node/` and `client/core/conversation.js` | [Node server](server/node/README.md) |
| A chat on a WordPress site | `wordpress/agentic-components/` | [WordPress plugin](wordpress/README.md) |
| A server or client in another language | nothing: follow the protocol | [Protocol](protocol/README.md) and its [examples](protocol/examples/) |

## What is where

```
protocol/              the contract: README, JSON Schema, and example exchanges every implementation is tested with
client/
├── tokens.css         the colours and sizes every interface shares, worked out from one accent colour
├── core/              conversation logic in plain JavaScript: no dependencies, no build
├── web-component/     <agentic-chat>: a complete chat as one HTML element
└── react/             the same chat in React, Tailwind and shadcn/ui
server/
├── python/            protocol, agent loop, adapters for Claude and OpenAI-compatible APIs, three example servers
└── node/              the same, in JavaScript
wordpress/             a WordPress plugin that embeds the web component, with an optional server-side route
examples/              two sample chats used by the demos: a general assistant, and a clinic's aftercare guide
docs/concepts/         why things are built the way they are
scripts/               repository chores, such as copying the web component into the WordPress plugin
```

## Working on this repository

Everything is checked by one command:

```bash
pnpm check
```

It typechecks the JavaScript and TypeScript, runs the JavaScript tests (Vitest), the Python tests (`unittest`) and the PHP tests, and builds the demos into `dist/`. The pieces you can run separately:

| Command | What it does |
|---|---|
| `pnpm dev` | Serves the demos with live reload. |
| `pnpm test` | JavaScript tests: core, web component Markdown, Node server, and the WordPress copy check. |
| `pnpm test:python` | Python tests. Install `anthropic`, `openai` and `jsonschema` to run all of them; without them, those tests are skipped. |
| `pnpm test:php` | Tests for the WordPress plugin's stream relay. |
| `pnpm typecheck` | Checks types across the TypeScript and the JSDoc-typed JavaScript. |
| `pnpm sync:wordpress` | Copies the web component into the WordPress plugin after you change `client/`. |

No test calls a real model API. The adapters are tested against fake providers, so the tests cost nothing and run offline.

Vite and the `package.json` here are only for working on the repository. Nothing in `client/core/`, `client/web-component/` or `server/` needs them.
