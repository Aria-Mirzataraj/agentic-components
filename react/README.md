# Build the chat

In this guide you add a chat to a React app. It takes about 15 minutes. At the end the chat answers with replies you wrote yourself, which is the best way to see how it works. Connecting a real AI is the [next guide](../server/README.md).

## What you need

A React project that uses Tailwind and TypeScript. If you have one, skip to step 1.

If you don't, this makes one. You need [Node](https://nodejs.org) installed. In a terminal:

```bash
npm create vite@latest my-chat -- --template react-ts
cd my-chat
npm install
npm install tailwindcss @tailwindcss/vite
```

Then tell the project to use Tailwind, in two places. Replace everything in `vite.config.ts` with:

```ts
import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"

export default defineConfig({ plugins: [react(), tailwindcss()] })
```

And replace everything in `src/index.css` with:

```css
@import "tailwindcss";
```

## Step 1: Copy the files

Copy this `react` folder into your project's `src` folder, and rename it `chat`. You now have:

```
src/chat/
    message.ts        the message format
    MessageList.tsx   shows a conversation
    Composer.tsx      the box you type in
    Chat.tsx          the two joined together
    serverReply.ts    used later, to reach a real AI
```

There is nothing to install. The files only need React.

## Step 2: Show a chat

Replace everything in `src/App.tsx` with:

```tsx
import { Chat } from "./chat/Chat"

export default function App() {
    return (
        <main className="mx-auto h-screen max-w-xl p-6">
            <Chat reply={async () => "Hello! I am not a real AI yet."} className="h-full" />
        </main>
    )
}
```

Start your app with `npm run dev` and open the address it prints. Type something and press Enter. The chat answers with the same sentence every time.

That sentence comes from `reply`. `Chat` handles the screen, and `reply` decides what the AI says. That split is the main thing to understand about these components.

## Step 3: Read the conversation

`reply` is not called empty-handed. It is given the whole conversation so far, as a list of messages:

```js
[
    { role: "user", content: "Hi" },
    { role: "assistant", content: "Hello! I am not a real AI yet." },
    { role: "user", content: "What can you do?" }
]
```

Each message has a `role` (who is speaking) and `content` (what they said). There are three roles:

| Role | Who is speaking |
|---|---|
| `user` | the person typing |
| `assistant` | the AI |
| `system` | you, the developer, giving the AI instructions. It is never shown on screen. |

Use the list to write a reply that reacts to what was typed. Change the `Chat` line to:

```tsx
<Chat
    reply={async (messages) => {
        const last = messages[messages.length - 1]
        return `You said "${last.content}". That was message number ${messages.length}.`
    }}
    className="h-full"
/>
```

Why the whole conversation and not just the last message? Because an AI remembers nothing between questions. Every time you ask, you send everything said so far, and it reads it all again. This is true of every AI in the [API guide](../providers/README.md).

## Step 4: Answer piece by piece

Real AIs write their answer a few words at a time, and showing those words as they arrive feels much faster than waiting for the full answer. This is called **streaming**.

`reply` can stream by being a *generator*: a function written with `function*` that hands back several values, one `yield` at a time. Put this above `App`:

```tsx
async function* slowReply() {
    for (const word of ["This ", "answer ", "arrives ", "one ", "word ", "at ", "a ", "time."]) {
        await new Promise((resolve) => setTimeout(resolve, 200)) // wait 0.2 seconds
        yield word
    }
}
```

and use it:

```tsx
<Chat reply={slowReply} className="h-full" />
```

So `reply` has two allowed shapes, and `Chat` accepts either:

```ts
async (messages) => "the whole answer"                       // all at once
async function* (messages) { yield "the "; yield "answer" }  // piece by piece
```

## Step 5: Start with messages already there

`initialMessages` sets the conversation the chat begins with. Two common uses are a greeting and a system prompt:

```tsx
<Chat
    reply={slowReply}
    initialMessages={[
        { role: "system", content: "You are a cooking assistant. Keep answers short." },
        { role: "assistant", content: "Hi! What are you cooking today?" }
    ]}
    className="h-full"
/>
```

The greeting shows up. The system message doesn't, but it is in the list `reply` receives, so a real AI will read and follow it.

## Step 6: Listen to the conversation

`onChange` is how the conversation gets out of `Chat`. It is called every time the AI finishes an answer, with the full list. Here it saves the chat in the browser, and `initialMessages` loads it back, so a page refresh no longer loses it:

```tsx
<Chat
    reply={slowReply}
    initialMessages={JSON.parse(localStorage.getItem("chat") ?? "[]")}
    onChange={(messages) => localStorage.setItem("chat", JSON.stringify(messages))}
    className="h-full"
/>
```

You now know everything `Chat` does. The next step is to [connect a real AI](../server/README.md), which changes one line: the `reply`.

---

## What goes in and what comes out

### `Chat`

| | Name | What it is |
|---|---|---|
| In | `reply` | The function that produces the AI's answer. Required. |
| In | `initialMessages` | The conversation to start with. Leave it out to start empty. |
| In | `placeholder` | The grey text in the empty message box. |
| In | `className` | Extra Tailwind classes for the outer box, for example its height. |
| Out | `onChange(messages)` | Called with the whole conversation each time the AI finishes an answer. |

If `reply` fails (it throws an error), `Chat` shows the error's message with a **Try again** button, and keeps what the person typed.

### `MessageList`

| | Name | What it is |
|---|---|---|
| In | `messages` | The conversation to show. System messages are skipped. An assistant message with empty `content` is shown as "still writing". |
| In | `className` | Extra Tailwind classes. |

It has no outputs. It only displays what it is given.

### `Composer`

| | Name | What it is |
|---|---|---|
| In | `disabled` | `true` to hold sending back, for example while the AI is answering. |
| In | `placeholder` | The grey text in the empty box. |
| In | `className` | Extra Tailwind classes. |
| Out | `onSend(message)` | Called with `{ role: "user", content: "what they typed" }`. |

Enter sends. Shift + Enter starts a new line.

## Using the pieces on their own

`MessageList` and `Composer` don't know about each other, or about `Chat`. Use one without the other whenever that fits better.

Showing a saved conversation, with no way to type:

```tsx
<MessageList messages={savedConversation} />
```

A shared notes box with no AI at all, where you do the wiring that `Chat` normally does:

```tsx
import { useState } from "react"
import { Composer } from "./chat/Composer"
import { MessageList } from "./chat/MessageList"
import type { Message } from "./chat/message"

export default function Notes() {
    const [messages, setMessages] = useState<Message[]>([])
    return (
        <div className="flex h-screen flex-col">
            <MessageList messages={messages} className="flex-1" />
            <Composer onSend={(message) => setMessages([...messages, message])} />
        </div>
    )
}
```

When you want a chat that behaves differently from `Chat`, read [`Chat.tsx`](Chat.tsx). It is about 80 lines, and most of it is the one function that calls `reply`.

## Changing how it looks

The looks are Tailwind classes inside the three `.tsx` files. They are your files now, so edit the classes directly. For example, the colour of your own messages is the `bg-neutral-900` in `MessageList.tsx`: change it to `bg-blue-600` for blue bubbles.

Dark mode works by itself. Each colour has a `dark:` partner, which Tailwind applies when the device is in dark mode.

## Good to know

- **Messages are plain text.** AIs often answer in Markdown (`**bold**`, lists, code blocks), and it is shown as typed, not formatted. To format it, render `message.content` with a Markdown library such as `react-markdown` in `MessageList.tsx`.
- **Text only, for now.** Images and files are not part of the message format yet.
