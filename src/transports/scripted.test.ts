import { describe, expect, it } from "vitest"
import type { ChatEvent } from "../chat/types.ts"
import { scriptedTransport } from "./scripted.ts"
import type { Script } from "./scripted.ts"

const script: Script = {
    pace: 0,
    rules: [
        { when: ["Shower"], reply: { text: "Keep it dry.", sources: [{ title: "Leaflet" }], suggestions: ["Baths?"] } },
        { when: ["fever"], reply: { text: "Please call.", urgent: true } },
        { when: ["break"], reply: { text: "", fail: true } }
    ],
    fallback: { text: "Not in our material." }
}

async function ask(message: string, signal = new AbortController().signal): Promise<ChatEvent[]> {
    const events: ChatEvent[] = []
    for await (const event of scriptedTransport(script).send({ message, history: [], signal })) events.push(event)
    return events
}

const textOf = (events: ChatEvent[]): string => events.map((event) => (event.type === "text" ? event.delta : "")).join("")

describe("the scripted transport", () => {
    it("streams the matching reply word by word, then its sources and suggestions", async () => {
        const events = await ask("can I SHOWER yet?")
        expect(textOf(events)).toBe("Keep it dry.")
        expect(events.filter((event) => event.type === "text")).toHaveLength(3)
        expect(events.slice(-2)).toEqual([
            { type: "sources", sources: [{ title: "Leaflet" }] },
            { type: "suggestions", items: ["Baths?"] }
        ])
    })

    it("signals urgency before any text", async () => {
        expect((await ask("I have a fever"))[0]).toEqual({ type: "urgent" })
    })

    it("falls back when nothing matches", async () => {
        expect(textOf(await ask("what is the capital of France?"))).toBe("Not in our material.")
    })

    it("fails when the script says so", async () => {
        await expect(ask("break please")).rejects.toThrow()
    })

    it("sends nothing more once aborted", async () => {
        const controller = new AbortController()
        controller.abort()
        expect(await ask("shower", controller.signal)).toEqual([])
    })
})
