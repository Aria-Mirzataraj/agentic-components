# The chat: `agentic-chat.js`

An AI chat for any website, in **one file** with no dependencies. Copy the file, add two lines of HTML, and a chat button appears in the bottom-right corner of the page.

<img src="screenshots/open.png" alt="The chat, open" width="400">

## Try it now

Double-click [`index.html`](index.html) to open it in your browser. With no server behind it, the chat runs in **demo mode** and answers from the page itself, so you can try it straight away. To talk to a real AI model, start one of the [servers](../servers/) and open the page through it.

## Use it in your own page

1. Copy `agentic-chat.js` into your project.
2. Add these two lines to your HTML, anywhere in the `<body>`:

```html
<script src="agentic-chat.js" defer></script>
<agentic-chat endpoint="/api/chat"></agentic-chat>
```

That's it. The `endpoint` is the address of a server that answers the messages; the [servers](../servers/) folder has ready-made ones in Python and Node.

## The chat button in the corner

By default the chat appears as a round button, **fixed to the bottom-right corner of the screen**:

![The chat button in the corner of a page](screenshots/closed.png)

- It stays in place while the page scrolls, and sits **on top of everything else** on the page, so it is always reachable.
- **Clicking it opens the chat** in a panel just above it. Clicking it again, pressing <kbd>Esc</kbd> or using the × closes it.
- **The conversation is kept while the panel is closed**, so people can close it, read the page, and carry on.
- **On a phone**, the open chat fills the screen.

Use `position="bottom-left"` to put it in the other corner.

### Inside the page instead

To show the chat as part of the page (on a "Contact" or "Help" page, say), add `inline`. There is then no button: the chat fills the box it is given.

```html
<agentic-chat endpoint="/api/chat" inline style="height: 600px"></agentic-chat>
```

## Options

Every option is an attribute, and every one is optional.

| Attribute | What it does | Example |
|---|---|---|
| `endpoint` | The server that answers. Default: `/api/chat` | `endpoint="https://example.com/api/chat"` |
| `name` | The name at the top of the chat. Default: `Assistant` | `name="Ava"` |
| `subtitle` | A short line under the name | `subtitle="Usually answers in seconds"` |
| `greeting` | The heading shown before the first message | `greeting="Hi! How can I help?"` |
| `intro` | A sentence under the greeting | `intro="Ask me about our products."` |
| `suggestions` | Questions to click, separated by `\|` | `suggestions="Opening hours?\|Where are you?"` |
| `placeholder` | The text in the empty message box | `placeholder="Type your question…"` |
| `footer` | Small print under the message box | `footer="AI can make mistakes."` |
| `accent` | The colour of the button and the send arrow. Any CSS colour. Default: black | `accent="#2563eb"` |
| `theme` | `light`, `dark`, or `auto` (follows the visitor's device). Default: `light` | `theme="auto"` |
| `avatar` | An image for the assistant, instead of the sparkle | `avatar="/logo.png"` |
| `position` | `bottom-right` or `bottom-left`. Default: `bottom-right` | `position="bottom-left"` |
| `inline` | Show the chat in the page instead of behind a button | `inline` |
| `open` | Start with the chat already open | `open` |
| `demo` | Answer from the page itself, without a server, for trying the chat out | `demo` |

A full example:

```html
<agentic-chat
    endpoint="/api/chat"
    name="Ava"
    subtitle="Our assistant"
    greeting="Hi! How can I help?"
    suggestions="What do you offer?|How do I get started?"
    accent="#2563eb"
    theme="auto"
></agentic-chat>
```

With `theme="dark"` (or `theme="auto"` on a device set to dark):

<img src="screenshots/dark.png" alt="The chat in dark mode" width="400">

To change the font, set `--agentic-font` in your CSS: `agentic-chat { --agentic-font: "Inter", sans-serif; }`.

## Control it from JavaScript

```js
const chat = document.querySelector("agentic-chat")

chat.open()            // open the panel
chat.close()           // close it
chat.toggle()          // open if closed, close if open
chat.send("Hello!")    // send a message as if it had been typed
chat.reset()           // start a new conversation
chat.messages          // the conversation so far: [{ role, content }, ...]
```

For example, a "Chat with us" link anywhere on the page:

```html
<a href="#" onclick="document.querySelector('agentic-chat').open(); return false">Chat with us</a>
```

## Use it with React, Vue or any framework

The chat is a normal HTML element, so frameworks use it like any other tag. Load the script once (in `index.html`, or by importing the file), then:

```jsx
// React
export function App() {
    return <agentic-chat endpoint="/api/chat" name="Ava" />
}
```

```vue
<!-- Vue -->
<template>
    <agentic-chat endpoint="/api/chat" name="Ava" />
</template>
```

(In Vue, tell the compiler the tag is a custom element: `compilerOptions.isCustomElement = (tag) => tag === "agentic-chat"`.)

## What the server must do

If you write your own server, or connect the chat to an existing one, this is all it needs to do.

**The chat sends** a `POST` request to `endpoint`, with the whole conversation as JSON. The last message is the one just typed:

```json
{
    "messages": [
        { "role": "user", "content": "What is the capital of France?" },
        { "role": "assistant", "content": "Paris." },
        { "role": "user", "content": "And of Spain?" }
    ]
}
```

**The server answers** with `Content-Type: text/event-stream`, sending the answer in pieces as the model writes it. Each piece is a `data:` line followed by an empty line, and the answer ends with `[DONE]`:

```
data: {"text": "The capital"}

data: {"text": " of Spain is Madrid."}

data: [DONE]

```

To report a problem, send `data: {"error": "What went wrong"}` before `[DONE]`. The chat shows it with a "Try again" button.

Why the whole conversation every time? Then the server needs to remember nothing between messages: no database, no sessions. AI model APIs work the same way.

## How it works

The file is organised in five parts, each explained by comments inside it:

1. **Styles.** The chat draws inside a *shadow root*, a private part of the page. Your website's CSS can't change the chat, and the chat's CSS can't change your website.
2. **Icons.** Small SVG drawings, so no image files are needed.
3. **Markdown.** AI models format their answers in Markdown (`**bold**`, lists, code). The chat turns that into page elements one by one and **never** inserts the answer as HTML, so an answer containing `<script>` just shows those characters. Links open in a new tab, and only for `http`, `https` and `mailto` addresses.
4. **The server.** It sends the conversation with `fetch`, then reads the answer as it streams in. Network chunks can split a line in two, so text is kept until its line is complete.
5. **The element.** `customElements.define("agentic-chat", ...)` teaches the browser the new tag. When the browser meets `<agentic-chat>`, it builds the chat and keeps it up to date as the conversation changes.

## Good to know

- **Never put an API key in the page.** Anyone can read a web page's code. The chat talks only to *your* server, and your server holds the key.
- **Nothing is stored.** The conversation lives in the page's memory. Reloading the page or pressing "New chat" (the ↻ button) clears it.
- **Browser support:** every current version of Chrome, Edge, Firefox and Safari.
