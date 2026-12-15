import { describe, expect, it } from "vitest"
import { createChat } from "./chat.js"
import { phraseGuard } from "./guards.js"
import { scriptedTransport } from "./transports.js"

const script = {
    pace: 0,
    rules: [
        { when: ["hello"], events: [{ type: "text.delta", text: "Hi there." }] },
        { when: ["fail"], events: [], fail: true },
        {
            when: ["note"],
            events: [
                { type: "tool.call", id: "c1", name: "save_note", input: { text: "milk" } },
                { type: "approval.request", tool_call_id: "c1" }
            ],
            afterApproval: {
                approved: [{ type: "text.delta", text: "Saved." }],
                denied: [{ type: "text.delta", text: "Not saved." }]
            }
        }
    ],
    fallback: [{ type: "text.delta", text: "I only know hello." }]
}

/** Resolves once the chat is no longer busy. */
const settled = (chat) =>
    new Promise((resolve) => {
        const off = chat.subscribe(() => {
            if (!chat.getState().busy) (off(), resolve(chat.getState()))
        })
    })

describe("createChat", () => {
    it("streams an answer and tells subscribers", async () => {
        const chat = createChat({ transport: scriptedTransport(script) })
        expect(chat.send("hello")).toBe(true)
        expect(chat.getState().busy).toBe(true)
        const state = await settled(chat)
        expect(state.messages.at(-1)).toMatchObject({ status: "done", parts: [{ type: "text", text: "Hi there." }] })
    })

    it("refuses empty text and a second message while busy", () => {
        const chat = createChat({ transport: scriptedTransport(script) })
        expect(chat.send("   ")).toBe(false)
        chat.send("hello")
        expect(chat.send("again")).toBe(false)
    })

    it("waits for approval, then continues the same message", async () => {
        const chat = createChat({ transport: scriptedTransport(script) })
        chat.send("save a note")
        let state = await settled(chat)
        expect(state.messages.at(-1).parts[0]).toMatchObject({ status: "awaiting_approval" })
        expect(chat.send("something else")).toBe(false)
        chat.approve("c1", true)
        state = await settled(chat)
        expect(state.messages).toHaveLength(2)
        expect(state.messages.at(-1).parts).toMatchObject([{ status: "done" }, { type: "text", text: "Saved." }])
    })

    it("shows a failure in place and can retry it", async () => {
        const chat = createChat({ transport: scriptedTransport(script) })
        chat.send("fail please")
        let state = await settled(chat)
        expect(state.messages.at(-1)).toMatchObject({ status: "error", parts: [{ type: "error" }] })
        chat.retry()
        state = await settled(chat)
        expect(state.messages).toHaveLength(2)
    })

    it("stops an answer, keeping what arrived", async () => {
        const chat = createChat({ transport: scriptedTransport({ ...script, pace: 5 }) })
        chat.send("hello")
        chat.stop()
        const state = await settled(chat)
        expect(state.messages.at(-1).status).toBe("stopped")
    })

    it("runs guards before the server answers", () => {
        const guard = phraseGuard({ phrases: ["chest pain"], notice: { level: "urgent", title: "Call for help now" } })
        const chat = createChat({ transport: scriptedTransport({ ...script, pace: 5 }), guards: [guard] })
        chat.send("I have Chest-Pain")
        expect(chat.getState().messages.at(-1).parts).toEqual([{ type: "notice", level: "urgent", title: "Call for help now" }])
        chat.reset()
        expect(chat.getState()).toEqual({ messages: [], busy: false })
    })
})
