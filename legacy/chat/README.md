# AI chat

A chat button for the corner of any website. Click it, and a chat opens where you can talk to an AI.

<img src="screenshots/open.png" alt="The chat, open" width="400">

The whole chat is **one file**, [`agentic-chat.js`](agentic-chat.js). Nothing else to install. New here? Start with the [step-by-step guide](../README.md).

## Add it to a page

Put `agentic-chat.js` next to your page, and add these two lines anywhere inside the `<body>`:

```html
<script src="agentic-chat.js" defer></script>
<agentic-chat></agentic-chat>
```

The first line loads the chat. The second line puts it on the page.

The chat needs a server to answer (without one, add `demo` to try it in pretend mode). **To connect it to a free AI on your own computer, follow [Connect the chat to Ollama, step by step](../connect-to-ollama.md)**, which shows exactly what to put in the tag for each kind of page.

## Where it appears

The chat starts as a **round button in the bottom-right corner** of the screen:

![The chat button in the corner of a page](screenshots/closed.png)

- It stays in the corner when you scroll, and floats **on top of everything else** on the page.
- **Click it** to open the chat. Click it again, press <kbd>Esc</kbd>, or click the **×** to close it.
- Closing it doesn't lose the conversation. Open it again and everything is still there.
- On a phone, the open chat fills the whole screen.

**Want it inside the page instead?** Add the word `inline`. Then there's no button; the chat sits in the page like a picture would:

```html
<agentic-chat inline style="height: 500px"></agentic-chat>
```

## Settings

Add settings to the `<agentic-chat>` line to change how the chat looks and what it says. All of them are optional.

| Setting | What it changes | Example |
|---|---|---|
| `name` | The name at the top of the chat | `name="Robo"` |
| `subtitle` | A small line under the name | `subtitle="Here to help"` |
| `greeting` | The big message before you start chatting | `greeting="Hi! Ask me anything."` |
| `intro` | A smaller line under the greeting | `intro="I know a lot about space."` |
| `suggestions` | Question buttons you can click. Separate them with `\|` | `suggestions="What's a black hole?\|How big is the Sun?"` |
| `placeholder` | The grey text in the empty message box | `placeholder="Type here..."` |
| `footer` | Small text at the very bottom | `footer="AI can make mistakes."` |
| `accent` | The colour of the button. Any colour name or code | `accent="purple"` or `accent="#2563eb"` |
| `theme` | `light`, `dark`, or `auto` (matches your device) | `theme="dark"` |
| `avatar` | A picture for the AI, instead of the sparkle | `avatar="robot.png"` |
| `position` | Which corner: `bottom-right` or `bottom-left` | `position="bottom-left"` |
| `inline` | Show the chat inside the page, without the corner button | `inline` |
| `open` | Start with the chat already open | `open` |
| `demo` | Pretend mode: no AI, it just repeats what you type | `demo` |
| `endpoint` | Where the AI server is. Usually you don't need this | `endpoint="/api/chat"` |

Lots of settings at once:

```html
<agentic-chat
    name="Space Bot"
    subtitle="Ask me about the universe"
    greeting="Hi, explorer! What do you want to know?"
    suggestions="What's a black hole?|How far away is the Moon?|Is there life on Mars?"
    accent="#7c3aed"
    theme="dark"
></agentic-chat>
```

With `theme="dark"`:

<img src="screenshots/dark.png" alt="The chat in dark mode" width="400">

## Control it with JavaScript

If you know some JavaScript, you can control the chat from your page:

```js
const chat = document.querySelector("agentic-chat")

chat.open()           // open the chat
chat.close()          // close it
chat.send("Hello!")   // send a message, as if you typed it
chat.reset()          // start a new conversation
```

For example, a link that opens the chat:

```html
<a href="#" onclick="document.querySelector('agentic-chat').open(); return false">Talk to our AI</a>
```

## On a website somewhere else

For a page on your own computer served by another program (like Live Server), see [case B of the Ollama tutorial](../connect-to-ollama.md#case-b-your-page-is-served-by-another-program-on-your-computer).

The chat talks to the server at `/api/chat` on the same website it is on. If your page is somewhere else (on your school's website, say, while the server runs on another computer), you need two changes:

1. Tell the chat where the server is: `<agentic-chat endpoint="https://your-server-address/api/chat">`.
2. Tell the server that your page may use it. Browsers ask for this permission to keep websites safe from each other; it's called **CORS**. Start the server with your page's address in `ALLOWED_ORIGINS`, for example `ALLOWED_ORIGINS=https://my-site.com python server.py`.

## In React or Vue

The chat works like any HTML tag, so you can use it straight away. Load `agentic-chat.js` once in your `index.html`, then:

```jsx
// React
<agentic-chat name="Robo" accent="blue" />
```

```vue
<!-- Vue: also tell Vue it's a custom tag, with compilerOptions.isCustomElement -->
<agentic-chat name="Robo" accent="blue" />
```

## How it works

Open [`agentic-chat.js`](agentic-chat.js) and read along. It has five parts, each with comments:

1. **Styles**: how the chat looks. They're kept in the chat's own private space (a *shadow root*), so your website's styles can't mess up the chat, and the chat's styles can't mess up your website.
2. **Icons**: the little pictures, drawn with code, so there are no image files to copy.
3. **Markdown**: AIs write **bold**, lists and `code` using Markdown. The chat turns that into nicely formatted text. It is careful never to run anything the AI writes as code, so a sneaky answer can't break your page.
4. **The server**: how the chat sends your conversation and receives the answer a few words at a time.
5. **The element**: the part that makes `<agentic-chat>` a real HTML tag and draws everything you see.

### What the chat sends and receives

If you want to build your own server, in any language, this is all it needs to do.

The chat sends the whole conversation every time, with the newest message last:

```json
{
    "messages": [
        { "role": "user", "content": "What's the biggest planet?" },
        { "role": "assistant", "content": "Jupiter!" },
        { "role": "user", "content": "How big is it?" }
    ]
}
```

The server answers a few words at a time, then says `[DONE]`:

```
data: {"text": "Jupiter is about"}

data: {"text": " 11 times wider than Earth."}

data: [DONE]

```

If something goes wrong, the server sends `data: {"error": "what went wrong"}` and the chat shows a **Try again** button.

## Good to know

- **Never put a secret key in a web page.** Anyone can see a page's code. Keys belong on the server.
- **Nothing is saved.** Reloading the page, or clicking ↻ (new chat), clears the conversation.
- It works in Chrome, Edge, Firefox and Safari.
