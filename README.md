# Agentic Components

Free building blocks for adding an AI chat to your own app. You copy the files into your project, so there is no package to install and nothing hidden: every line is yours to read and change ([MIT license](LICENSE)).

![A chat with two questions and two answers](react/screenshot.png)

Version 2 is for **React**, **Tailwind** and **Node**. You need to be comfortable with basic JavaScript (variables, functions, arrays, objects) and to have made at least one React component before. Everything else is explained as it comes up.

## The whole idea

A conversation is a list of messages. Each message says who is speaking and what they said:

```js
const messages = [
    { role: "system", content: "You are a helpful assistant." },
    { role: "user", content: "Hi" },
    { role: "assistant", content: "Hello! How can I help?" }
]
```

This is the format OpenAI introduced, and most AI tools now understand it. Every piece in this repository reads it, writes it, or both:

| Piece | What it does with the list |
|---|---|
| [`MessageList`](react/MessageList.tsx) | shows it |
| [`Composer`](react/Composer.tsx) | lets a person write one new `user` message |
| [`Chat`](react/Chat.tsx) | joins the two, and asks the AI for each `assistant` message |
| [`providers/`](providers/) | sends it to a real AI: OpenAI, Claude, Gemini or Ollama |
| [`server/`](server/) | keeps your API key away from visitors |

The AI itself is one function that you hand to `Chat`. It receives the list and returns the next answer:

```tsx
<Chat reply={async (messages) => "Hello!"} />
```

Swap that function and you have swapped the AI. Nothing else has to change.

## Where to start

1. **[Build the chat](react/README.md).** About 15 minutes. You finish with a working chat on your screen that answers with pretend replies.
2. **[Connect a real AI](server/README.md).** About 10 minutes. It can be a free one that runs on your own computer.
3. **[How AI APIs work](providers/README.md).** Read this when you want to know what is actually sent to OpenAI, Claude, Gemini and Ollama, and how they differ.

## Looking for version 1?

The corner chat widget, its Python and Node servers and the WordPress plugin live in [`legacy/`](legacy/). They work exactly as before, and their guide is at [`legacy/README.md`](legacy/README.md).
