// A transport that answers from a script, for demos, screenshots and tests. It talks to nothing. A real backend
// implements the same `ChatTransport` and the interface does not change.
import type { ChatEvent, ChatTransport, Source } from "../chat/types.ts"

export type ScriptedReply = {
    text: string
    sources?: Source[]
    urgent?: boolean
    suggestions?: string[]
    /** Fail instead of answering, to show the error state. */
    fail?: boolean
}

export type ScriptedRule = {
    /** The rule answers a message that contains any of these, whatever the case. */
    when: string[]
    reply: ScriptedReply
}

export type Script = {
    rules: ScriptedRule[]
    /** The answer when no rule matches: a good place to show the assistant staying inside its material. */
    fallback: ScriptedReply
    /** Milliseconds between words. 0 sends everything at once. */
    pace?: number
}

const wait = (ms: number, signal: AbortSignal): Promise<void> =>
    new Promise((resolve) => {
        const timer = setTimeout(resolve, ms)
        signal.addEventListener(
            "abort",
            () => {
                clearTimeout(timer)
                resolve()
            },
            { once: true }
        )
    })

export function replyFor(script: Script, message: string): ScriptedReply {
    const asked = message.toLowerCase()
    return script.rules.find((rule) => rule.when.some((phrase) => asked.includes(phrase.toLowerCase())))?.reply ?? script.fallback
}

export function scriptedTransport(script: Script): ChatTransport {
    const pace = script.pace ?? 28
    return {
        async *send({ message, signal }): AsyncGenerator<ChatEvent> {
            const reply = replyFor(script, message)
            if (pace > 0) await wait(pace * 20, signal)
            if (reply.fail) throw new Error("the scripted backend was asked to fail")
            if (reply.urgent) yield { type: "urgent" }
            for (const piece of reply.text.split(/(?<=\s)/)) {
                if (signal.aborted) return
                yield { type: "text", delta: piece }
                if (pace > 0) await wait(pace, signal)
            }
            if (reply.sources) yield { type: "sources", sources: reply.sources }
            if (reply.suggestions) yield { type: "suggestions", items: reply.suggestions }
        }
    }
}
