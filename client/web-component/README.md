# Web component: `<agentic-chat>`

A complete chat as one HTML element, in plain JavaScript with no framework and no build step. It works in any page that can load a script: static HTML, WordPress, Django or Rails templates, a Shopify theme, or inside a React, Vue or Svelte app.

```html
<script type="module" src="/agentic/web-component/agentic-chat.js"></script>

<agentic-chat endpoint="/chat" style="height: 600px; --ac-accent: #0f766e"></agentic-chat>
```

Open [`demo.html`](demo.html) (via `pnpm dev`) to see it with two sample chats, in light and dark.

## How it works

- **A custom element.** `customElements.define("agentic-chat", ...)` teaches the browser a new tag. When the browser meets `<agentic-chat>`, it creates an `AgenticChat` object, and `connectedCallback` runs when the element is added to the page.
- **A shadow root.** The element draws inside a private DOM tree that the page's CSS cannot reach into, and its own CSS cannot leak out. A site's theme cannot break the chat. Colours still come through, because CSS custom properties cross into a shadow root (see [theming](../../docs/concepts/theming.md)).
- **The core does the work.** The element creates a chat with [`../core/chat.js`](../core/chat.js), subscribes to it, and redraws on every change. It redraws only the messages that changed, so open "Details" panels and text selections in older messages survive.
- **One renderer per part type.** `defaultRenderers` maps each [part](../../protocol/README.md#parts-what-a-message-is-made-of) type to a function that returns DOM nodes. Every string goes into the page as text, never as HTML (see [untrusted output](../../docs/concepts/untrusted-input-and-output.md)).
- **Safe Markdown.** [`markdown.js`](markdown.js) parses Markdown into a tree of plain objects, then builds elements from it. It covers what models write (lists, tables, code, emphasis, links) without any dependency.

## Configure it

| Attribute | Meaning |
|---|---|
| `endpoint` | The URL of a chat server that speaks the [protocol](../../protocol/README.md). |
| `config` | A [`ChatConfig`](../core/protocol.js) as JSON: title, welcome, banner, footer, colours. |
| `scheme` | `light`, `dark` or `auto` (follow the system). |

| Property (set from JavaScript) | Meaning |
|---|---|
| `config` | The same `ChatConfig`, as an object. |
| `transport` | Any [transport](../core/README.md#your-own-transport); overrides `endpoint`. |
| `guards` | [Guards](../../docs/concepts/guards-and-notices.md) run on what the person types. |
| `renderers` | Replacement renderers by part type. |
| `chat` | The underlying [chat](../core/README.md), to drive it from outside: `el.chat.send("Hi")`. |

```js
const el = document.querySelector("agentic-chat")
el.config = {
    title: "Support",
    welcome: { title: "How can we help?", suggestions: ["Where is my order?"] },
    banner: { text: "We reply within a day by email too.", level: "info" },
    linkHosts: ["help.example.com"]
}
```

Size the element like any block: give it a height (it defaults to 640px), or put it in a flex or grid layout.

### Change how a part looks

```js
import { h } from "./web-component/agentic-chat.js"

el.renderers = {
    citation: (part) => h("span", { class: "my-source" }, "Source: ", part.title)
}
```

`h(tag, attributes, ...children)` is the small helper the component uses itself: it creates an element, and turns string children into text nodes, so nothing can inject HTML.

## Copy it

Copy these, keeping the layout, since the files find each other by relative path:

```
agentic/
├── tokens.css              from client/tokens.css
├── core/                   from client/core/
└── web-component/          from client/web-component/ (demo.html and *.test.js are optional)
```

Then load `agentic/web-component/agentic-chat.js` with `<script type="module">`. Nothing to install, no build step. The browser needs to support custom elements, shadow DOM and CSS relative colours: every current version of Chrome, Edge, Firefox and Safari does.

## Try this

- In the demo, switch the scheme and the preset, then open your browser's developer tools and find the `#shadow-root` under `<agentic-chat>`.
- Set `--ac-accent` to a pale yellow on the element and see the header darken it so white text stays readable.
- Write a renderer for `suggestions` that shows them as a numbered list.
