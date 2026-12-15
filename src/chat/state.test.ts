import { describe, expect, it } from "vitest"
import { initialState, lastQuestion, matchesRedFlag, reduce } from "./state.ts"
import type { ChatAction, ChatState } from "./state.ts"

const run = (...actions: ChatAction[]): ChatState => actions.reduce(reduce, initialState)
const asked: ChatAction = { type: "asked", userId: "u", replyId: "r", text: "How do I shower?", urgent: false }

describe("the conversation", () => {
    it("adds the question and an empty reply that is still arriving", () => {
        const state = run(asked)
        expect(state.busy).toBe(true)
        expect(state.messages.map((m) => [m.role, m.text, m.status])).toEqual([
            ["user", "How do I shower?", "done"],
            ["assistant", "", "streaming"]
        ])
    })

    it("builds the reply from events", () => {
        const state = run(
            asked,
            { type: "event", event: { type: "text", delta: "Keep it " } },
            { type: "event", event: { type: "text", delta: "dry." } },
            { type: "event", event: { type: "sources", sources: [{ title: "Leaflet" }] } },
            { type: "event", event: { type: "suggestions", items: ["And baths?"] } },
            { type: "settled", outcome: "done" }
        )
        expect(state.busy).toBe(false)
        expect(state.messages.at(-1)).toMatchObject({
            text: "Keep it dry.",
            status: "done",
            urgent: false,
            sources: [{ title: "Leaflet" }],
            suggestions: ["And baths?"]
        })
    })

    it("marks the reply urgent when the backend says so, and keeps it urgent", () => {
        const state = run(asked, { type: "event", event: { type: "urgent" } }, { type: "settled", outcome: "done" })
        expect(state.messages.at(-1)?.urgent).toBe(true)
    })

    it("marks the reply urgent from the first moment when the question raised a red flag", () => {
        expect(run({ ...asked, urgent: true }).messages.at(-1)?.urgent).toBe(true)
    })

    it("ignores events that arrive when no answer is in progress", () => {
        const settled = run(asked, { type: "settled", outcome: "stopped" })
        expect(reduce(settled, { type: "event", event: { type: "text", delta: "late" } })).toBe(settled)
        expect(reduce(initialState, { type: "event", event: { type: "urgent" } })).toBe(initialState)
    })

    it("retries in place of the failed reply, keeping an urgent signpost", () => {
        const failed = run({ ...asked, urgent: true }, { type: "event", event: { type: "text", delta: "par" } }, { type: "settled", outcome: "error" })
        const retried = reduce(failed, { type: "retried", replyId: "r2" })
        expect(retried.busy).toBe(true)
        expect(retried.messages).toHaveLength(2)
        expect(retried.messages.at(-1)).toMatchObject({ id: "r2", text: "", status: "streaming", urgent: true })
        expect(lastQuestion(retried.messages)).toBe("How do I shower?")
    })

    it("does not retry while busy or with nothing to retry", () => {
        const busy = run(asked)
        expect(reduce(busy, { type: "retried", replyId: "x" })).toBe(busy)
        expect(reduce(initialState, { type: "retried", replyId: "x" })).toBe(initialState)
    })

    it("forgets everything on reset", () => {
        expect(run(asked, { type: "reset" })).toBe(initialState)
    })
})

describe("red flags", () => {
    const flags = ["chest pain", "can't breathe"]

    it("matches whole phrases whatever the case, punctuation or spacing", () => {
        expect(matchesRedFlag("I have CHEST   pain!", flags)).toBe(true)
        expect(matchesRedFlag("i cant breathe", ["cant breathe"])).toBe(true)
        expect(matchesRedFlag("I can't breathe properly", flags)).toBe(true)
    })

    it("does not match inside other words, or with no flags", () => {
        expect(matchesRedFlag("my treasure chest painting", flags)).toBe(false)
        expect(matchesRedFlag("chest pain", [])).toBe(false)
        expect(matchesRedFlag("anything", ["", "  "])).toBe(false)
    })
})
