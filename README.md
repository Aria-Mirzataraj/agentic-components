# Care Chat

A reusable chat interface for out-of-hours care guidance: post-operative questions, wound care, aftercare instructions. It is a frontend only. It knows nothing about any AI vendor, keeps no data and makes no network request of its own; whatever answers the questions plugs in behind one small interface.

| Welcome | Urgent signpost | Dark, second provider |
|---|---|---|
| ![The welcome screen](docs/welcome.png) | ![The urgent-care signpost](docs/urgent.png) | ![Dark scheme with another provider's brand](docs/dark.png) |

## Run it

```bash
pnpm install
```

```bash
pnpm dev
```

The demo opens with two made-up providers and a scripted backend, so everything works with no server. `pnpm check` runs the typecheck, the tests and a production build into `dist/`, which is a static site that can be hosted anywhere.

Try asking the demo about showering or dressings (answers with sources), "my wound is swelling" (the backend signals urgency), "I have chest pain" (a red-flag phrase, caught before the backend answers), "what is the weather" (out of scope) and "test error" (the failure state).

## Use it

```tsx
import { CareChat, Launcher } from "./src/index.ts"
import "./src/styles.css"

// A full page or a card: it fills the box it is given.
<CareChat config={config} transport={transport} />

// Or a floating button in the corner of an existing page.
<Launcher config={config} transport={transport} />
```

### One config per provider

Everything a provider sees as theirs is in one object (`ChatConfig` in `src/chat/types.ts`), so one build serves every provider:

```ts
const config: ChatConfig = {
    provider: { name: "Harbour Surgical Clinic", tagline: "Out-of-hours aftercare guidance", logoUrl: "/logo.png" },
    theme: { accent: "oklch(0.58 0.1 195)", scheme: "auto" },
    welcome: { title: "How can we help with your recovery?", body: "…", suggestions: ["When can I shower after surgery?"] },
    emergency: { text: "This chat is not for emergencies. If it is life-threatening, call 999." },
    urgent: {
        title: "This may need urgent attention",
        body: "We can't assess symptoms in this chat. Please speak to someone now.",
        contacts: [{ label: "Out-of-hours nurse", detail: "0000 000 0000", href: "tel:00000000000" }]
    },
    redFlags: ["chest pain", "can't breathe", "bleeding heavily"],
    disclaimer: "General guidance from our published leaflets. It is not a diagnosis."
}
```

`accent` takes any CSS colour. The whole palette, light and dark, is derived from it, and it is darkened where needed so text on it stays readable.

### One interface for the backend

A backend is anything that turns a message into a stream of events (`ChatTransport` in `src/chat/types.ts`):

```ts
type ChatTransport = {
    send: (request: { message: string; history: readonly ChatMessage[]; signal: AbortSignal }) => AsyncIterable<ChatEvent>
}

type ChatEvent =
    | { type: "text"; delta: string } // the next piece of the answer (Markdown)
    | { type: "sources"; sources: { title: string; detail?: string }[] } // the provider documents it draws on
    | { type: "urgent" } // show the urgent-care signpost
    | { type: "suggestions"; items: string[] } // follow-up questions
```

For example, against an endpoint that streams one JSON event per line:

```ts
const transport: ChatTransport = {
    async *send({ message, history, signal }) {
        const response = await fetch("/api/chat", {
            method: "POST",
            credentials: "same-origin",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ message, history: history.map(({ role, text }) => ({ role, text })) }),
            signal
        })
        if (!response.ok || !response.body) throw new Error("the chat service did not answer")
        let buffered = ""
        for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
            const lines = (buffered + chunk).split("\n")
            buffered = lines.pop() ?? ""
            for (const line of lines) if (line.trim() !== "") yield JSON.parse(line)
        }
    }
}
```

Throwing shows the error state with a retry. Aborting `signal` is how the stop button and "New chat" cancel an answer. `scriptedTransport` (`src/transports/scripted.ts`) is the demo's implementation and is handy in tests.

## Built for care settings

- **Emergencies come first.** A strip that this is not an emergency service is always on screen.
- **Urgent questions get a signpost, not an answer.** The urgent card has its own colour and shape, one-tap contacts, and is announced to screen readers. It appears when the backend sends `urgent`, and also at once when a message contains one of the provider's `redFlags`, as a net under the backend's own judgement. Red flags are plain phrase matching, not triage.
- **Answers show where they came from.** Each answer lists the provider documents it draws on.
- **Nothing is stored.** The conversation lives in memory: no cookies, no local storage. "New chat" or leaving the page clears it.
- **No personal details asked for.** A reminder sits under the input, and the kit collects nothing but the question.
- **Answers are treated as untrusted text.** The Markdown renderer shows raw HTML as text, loads no images and opens no links, except `https` links to hosts listed in `linkHosts`.
- **Accessible.** Keyboard throughout, labelled controls, a live conversation log, reduced-motion support, light and dark schemes.

## What a frontend cannot do

These belong to the page and the service around the kit:

- **Who may use it.** "Customers only" is enforced by signing people in and by the backend refusing anyone else. Hiding the chat is not access control.
- **What the assistant knows and says.** Keeping answers to the provider's material, refusing to diagnose and deciding what is urgent are the backend's job. The kit shows what it is sent.
- **Secrets.** Never put a key in the page. The browser should call the provider's own authenticated endpoint, which holds any credentials.
- **Isolation.** The theme is scoped to the kit's own element, but Tailwind's reset is global. To put the chat on a page you do not control, host the built site and embed it in an `<iframe>`; pair that with a content security policy that allows only your chat endpoint.

## Layout

- `src/chat/`: the kit. `types.ts` is the contract, `state.ts` the conversation as a pure state machine, `useChat.ts` drives it from a transport, and the rest is the interface.
- `src/components/ui/`, `src/markdown/`: shadcn components on Base UI and a safe Markdown renderer.
- `src/transports/scripted.ts`: the demo backend.
- `src/demo/`: the demo page and its two sample providers.

All provider names, phone numbers and guidance in the demo are invented sample content, not medical advice.
