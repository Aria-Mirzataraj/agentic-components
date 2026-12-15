# Streaming events

A model writes its answer a few characters at a time, and a long answer can take a minute. If the interface waited for the whole answer before showing anything, the person would stare at a spinner for that minute. So the answer is **streamed**: sent piece by piece as it is written, and shown as it arrives.

## Events, not just text

The simplest stream would be the raw text. But an agent's answer is more than text. While answering it may think, call a tool, wait for the tool, cite a source, or warn about something. A plain text stream has no way to say "a tool call starts here" or "this part is a warning".

So the stream is a series of **events**, each a small JSON object with a `type`:

```json
{"type": "text.delta", "text": "Let me check. "}
{"type": "tool.call", "id": "c1", "name": "get_time", "input": {}}
{"type": "tool.result", "tool_call_id": "c1", "output": {"time": "14:05"}}
{"type": "text.delta", "text": "It is 14:05."}
{"type": "done"}
```

`delta` means "a change": a `text.delta` is not the whole text, only the next piece to add.

## Messages are lists of parts

Applying those events gives a message made of **parts**, in the order they happened:

```json
[
    { "type": "text", "text": "Let me check. " },
    { "type": "tool_call", "id": "c1", "name": "get_time", "status": "done", "output": { "time": "14:05" } },
    { "type": "text", "text": "It is 14:05." }
]
```

Two design choices fall out of this.

**Each kind of part gets its own renderer.** The interface looks up a function (or a React component) by `part.type`. A tool call is drawn as a card with its status, a notice as a coloured box, a citation as a chip. Adding a new kind of part means adding one renderer; nothing else in the interface changes. You can see the registry in [`client/web-component/agentic-chat.js`](../../client/web-component/agentic-chat.js) (`defaultRenderers`) and [`client/react/chat/parts.tsx`](../../client/react/chat/parts.tsx).

**Text after a tool call is a new part.** `text.delta` appends to the last part only when that part is text. So "Let me check" stays above the tool card and "It is 14:05" goes below it, matching the order of events. Had all text been one string, the tool card would have had nowhere to sit.

## One function gives events their meaning

What each event does to a message is decided in exactly one function per language: `applyEvent(message, event)` returns the new message. It is pure: no network, no screen, no clock, just data in and data out. That has two big benefits:

- It can be tested by feeding it recorded events, which is what the files in [`protocol/examples/`](../../protocol/examples/) are.
- The same function serves both sides. The browser uses it to draw the answer; the server uses it to keep track of the answer it is building, so it can hand the conversation back to the model after a tool runs.

## Immutable updates

`applyEvent` never changes the message it is given; it returns a new one, and messages that did not change keep their identity. That makes "what changed?" a cheap question: `old === new`. The web component uses it to redraw only the message that is still streaming, which keeps a long conversation smooth, and React uses the same idea to decide what to re-render.

## Where to look

- The event table: [`protocol/README.md`](../../protocol/README.md#events-how-an-answer-arrives)
- The function: [`client/core/conversation.js`](../../client/core/conversation.js), [`server/python/agentic_protocol.py`](../../server/python/agentic_protocol.py)
- Things to try: open the web component demo, ask "What time is it?", and watch a `reasoning` part, a `tool_call` part and a `text` part appear in turn.
