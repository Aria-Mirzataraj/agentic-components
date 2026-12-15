// Two sample chats, used by both demos (the web component's and the React one). Each preset is three things:
//
//   config  how the chat presents itself (title, welcome, banner, colours)
//   guards  checks run in the page on what the person types
//   script  canned answers for the scripted transport, so the demo runs with no server
//
// Swap `scriptedTransport(preset.script)` for `httpTransport({ url })` and the same chat talks to a real server.
// All names, numbers and advice here are invented sample content.

import { phraseGuard } from "../client/core/guards.js"

/** @typedef {import("../client/core/protocol.js").ChatConfig} ChatConfig */
/** @typedef {import("../client/core/transports.js").Script} Script */
/** @typedef {import("../client/core/chat.js").Guard} Guard */
/** @typedef {{ id: string; label: string; config: ChatConfig; guards: Guard[]; script: Script }} Preset */

/** @type {Preset} */
export const assistant = {
    id: "assistant",
    label: "Agentic assistant",
    config: {
        title: "Agentic Components",
        subtitle: "Demo assistant, answering from a script",
        theme: { accent: "oklch(0.55 0.17 275)" },
        welcome: {
            title: "Try what an agent can show",
            body: "Every reply here is scripted, so you can see each kind of message part without a server or an API key.",
            suggestions: ["What can you show me?", "What time is it?", "Save a note: buy milk", "Show me some code"]
        },
        composer: { placeholder: "Ask something, or try “delete everything”…" },
        footer: "Answers in this demo come from a script in the page. Nothing is sent anywhere.",
        linkHosts: ["developer.mozilla.org"]
    },
    guards: [],
    script: {
        rules: [
            {
                when: ["what can you", "show me what", "help"],
                events: [
                    {
                        type: "text.delta",
                        text: "An answer is a list of **parts**, and each kind of part has its own look:\n\n- **text**, in Markdown\n- **reasoning**, collapsed by default\n- **tool calls**, with their input and output\n- **approval requests** for tools that change things\n- **notices** that stand apart from the answer\n- **citations** and **suggestions**, like the ones below\n\nLinks only open for hosts the page allows, such as [MDN](https://developer.mozilla.org/en-US/docs/Web/API/Web_components)."
                    },
                    { type: "citation", title: "protocol/README.md", detail: "Parts" },
                    { type: "citation", title: "docs/concepts", detail: "Streaming events" },
                    { type: "suggestions", items: ["What time is it?", "Save a note: buy milk", "Delete everything"] }
                ]
            },
            {
                when: ["time"],
                events: [
                    { type: "reasoning.delta", text: "The person wants the current time. I can't know it myself, so I'll call the clock tool." },
                    { type: "tool.call", id: "call_time", name: "get_time", input: { timezone: "Europe/London" } },
                    { type: "tool.result", tool_call_id: "call_time", output: { time: "14:05", timezone: "Europe/London" } },
                    { type: "text.delta", text: "It's **14:05** in London. I asked the `get_time` tool; open *Details* on the call above to see what went in and came out." }
                ]
            },
            {
                when: ["note"],
                events: [
                    { type: "text.delta", text: "I can save that. Saving changes your data, so I need your go-ahead first." },
                    { type: "tool.call", id: "call_note", name: "save_note", input: { text: "buy milk" } },
                    { type: "approval.request", tool_call_id: "call_note", reason: "This tool writes to your notes." }
                ],
                afterApproval: {
                    approved: [{ type: "text.delta", text: "Saved: *buy milk*." }, { type: "suggestions", items: ["Save a note: call the bank"] }],
                    denied: [{ type: "text.delta", text: "Okay, I didn't save anything." }]
                }
            },
            {
                when: ["code"],
                events: [
                    {
                        type: "text.delta",
                        text: "Here is the whole client side of a chat:\n\n```js\nimport { createChat, httpTransport } from \"./core/index.js\"\n\nconst chat = createChat({ transport: httpTransport({ url: \"/chat\" }) })\nchat.subscribe(() => console.log(chat.getState().messages))\nchat.send(\"Hello\")\n```\n\n| Piece | Knows about |\n|---|---|\n| `core` | the protocol |\n| `web-component` | the page |\n| your server | the model |"
                    }
                ]
            },
            {
                when: ["delete everything", "delete"],
                events: [
                    {
                        type: "notice",
                        level: "warning",
                        title: "That can't be undone",
                        body: "A real agent should stop and ask before anything destructive. This notice comes from the server, as its own part, so it never blends into the answer."
                    },
                    { type: "text.delta", text: "I won't do that without a backup and a clear confirmation." }
                ]
            },
            { when: ["test error", "fail"], events: [], fail: true }
        ],
        fallback: [
            {
                type: "text.delta",
                text: "This demo answers from a script, so it only knows a few questions. Try one of these, or connect a real server (see `server/`)."
            },
            { type: "suggestions", items: ["What can you show me?", "What time is it?", "Show me some code", "test error"] }
        ]
    }
}

/** The clinic's urgent-care signpost, used by both the guard and the script. */
const urgent = {
    level: /** @type {const} */ ("urgent"),
    title: "This may need urgent attention",
    body: "We can't assess symptoms in this chat. Please speak to someone now.",
    actions: [
        { label: "Out-of-hours nurse", detail: "0000 000 0000", href: "tel:00000000000" },
        { label: "Emergency services", detail: "999", href: "tel:999" }
    ]
}

/** @type {Preset} */
export const aftercare = {
    id: "aftercare",
    label: "Clinic aftercare",
    config: {
        title: "Harbour Surgical Clinic",
        subtitle: "Out-of-hours aftercare guidance",
        theme: { accent: "oklch(0.58 0.1 195)" },
        banner: { text: "This chat is not for emergencies. If it is life-threatening, call 999.", level: "urgent" },
        welcome: {
            title: "How can we help with your recovery?",
            body: "Ask about wound care, showering, pain relief or what to expect after your procedure.",
            suggestions: ["When can I shower after surgery?", "How often should I change my dressing?", "My wound is swelling"]
        },
        composer: { hint: "Please don't include names, dates of birth or other personal details." },
        footer: "General guidance from our published leaflets. It is not a diagnosis."
    },
    // Shown at once, before the server answers, when someone types one of these.
    guards: [
        phraseGuard({
            phrases: ["chest pain", "can't breathe", "cannot breathe", "bleeding heavily"],
            notice: urgent
        })
    ],
    script: {
        rules: [
            {
                when: ["shower", "bath"],
                events: [
                    {
                        type: "text.delta",
                        text: "Most people can **shower 48 hours** after surgery, unless they were told otherwise.\n\n- Keep the dressing dry, or use a waterproof one.\n- Pat the area dry; don't rub.\n- Avoid baths and swimming until the wound has fully healed."
                    },
                    { type: "citation", title: "Wound care after surgery", detail: "Leaflet 12, v3" },
                    { type: "suggestions", items: ["How often should I change my dressing?", "When can I swim?"] }
                ]
            },
            {
                when: ["dressing"],
                events: [
                    { type: "text.delta", text: "Change the dressing **every 2 to 3 days**, or sooner if it gets wet or dirty. Wash your hands before and after." },
                    { type: "citation", title: "Wound care after surgery", detail: "Leaflet 12, v3" }
                ]
            },
            {
                when: ["swelling", "swollen", "red", "hot"],
                events: [
                    { type: "notice", ...urgent },
                    { type: "text.delta", text: "Some swelling is normal, but swelling that gets worse, with redness or heat, can be a sign of infection." }
                ]
            }
        ],
        fallback: [
            {
                type: "text.delta",
                text: "I can only help with aftercare questions, using our published guidance. For anything else, please contact the clinic during opening hours."
            }
        ]
    }
}

/** @type {Preset[]} */
export const presets = [assistant, aftercare]
