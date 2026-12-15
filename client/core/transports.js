// Two transports. `httpTransport` sends the conversation to a server that speaks the protocol. `scriptedTransport`
// answers from a script in the page, for demos, screenshots and tests. The chat cannot tell them apart, which is the
// point: whatever sits behind the interface can change without the interface changing.

import { readEvents } from "./stream.js"

/** @typedef {import("./protocol.js").Transport} Transport */
/** @typedef {import("./protocol.js").ChatEvent} ChatEvent */

/**
 * @typedef {{
 *     url: string;
 *     headers?: Record<string, string>;
 *     credentials?: RequestCredentials;
 *     fetch?: typeof fetch
 * }} HttpOptions
 */

/**
 * POSTs `{ messages, input }` as JSON to `url` and reads the streamed answer.
 *
 * Never put a secret (an API key) in `headers` here: everything in a web page can be read by whoever opens it. The
 * server holds the keys; the page only talks to the server.
 *
 * @param {HttpOptions} options
 * @returns {Transport}
 */
export function httpTransport({ url, headers = {}, credentials = "same-origin", fetch: doFetch = globalThis.fetch.bind(globalThis) }) {
    return {
        async *send({ messages, input, signal }) {
            const response = await doFetch(url, {
                method: "POST",
                headers: {
                    "content-type": "application/json",
                    // Either framing is fine; the server picks one and says which in its Content-Type.
                    accept: "text/event-stream, application/x-ndjson",
                    ...headers
                },
                credentials,
                body: JSON.stringify({ messages, input }),
                signal
            })
            if (!response.ok) throw new Error(`the server answered ${response.status} ${response.statusText}`)
            yield* readEvents(response)
        }
    }
}

/**
 * @typedef {{
 *     when: string[];
 *     events: ChatEvent[];
 *     afterApproval?: { approved: ChatEvent[]; denied: ChatEvent[] };
 *     fail?: boolean
 * }} ScriptRule
 * A rule answers a message that contains any phrase in `when` (in any case) with its `events`. When those events ask
 * for approval, `afterApproval` is what follows the person's answer. `fail` throws instead, to show a network failure.
 *
 * @typedef {{ rules: ScriptRule[]; fallback: ChatEvent[]; pace?: number }} Script
 * `pace` is milliseconds between words; 0 sends everything at once (use it in tests).
 */

/**
 * @param {number} ms
 * @param {AbortSignal} signal
 * @returns {Promise<void>}
 */
const wait = (ms, signal) =>
    new Promise((resolve) => {
        const timer = setTimeout(resolve, ms)
        signal.addEventListener("abort", () => (clearTimeout(timer), resolve()), { once: true })
    })

/**
 * Plays a list of events the way a real model streams: text arrives a word at a time. A `done` is added at the end if
 * the script left it out.
 *
 * @param {ChatEvent[]} events
 * @param {number} pace
 * @param {AbortSignal} signal
 * @returns {AsyncGenerator<ChatEvent>}
 */
async function* play(events, pace, signal) {
    for (const event of events) {
        if (signal.aborted) return
        if (event.type === "text.delta" || event.type === "reasoning.delta") {
            for (const word of event.text.split(/(?<=\s)/)) {
                yield { type: event.type, text: word }
                if (pace > 0) await wait(pace, signal)
                if (signal.aborted) return
            }
        } else {
            yield event
            if (pace > 0) await wait(pace * 6, signal)
        }
    }
    if (events.at(-1)?.type !== "done") yield { type: "done" }
}

/**
 * @param {Script} script
 * @returns {Transport}
 */
export function scriptedTransport(script) {
    const pace = script.pace ?? 24
    return {
        async *send({ input, signal }) {
            if (pace > 0) await wait(pace * 16, signal)
            if (input.type === "approval") {
                const rule = script.rules.find((r) =>
                    r.events.some((e) => e.type === "approval.request" && e.tool_call_id === input.tool_call_id)
                )
                const after = rule?.afterApproval ?? { approved: [], denied: [] }
                const output = input.approved ? { ok: true } : "The person declined this tool call."
                yield { type: "tool.result", tool_call_id: input.tool_call_id, output, is_error: !input.approved }
                yield* play(input.approved ? after.approved : after.denied, pace, signal)
                return
            }
            const asked = input.text.toLowerCase()
            const rule = script.rules.find((r) => r.when.some((phrase) => asked.includes(phrase.toLowerCase())))
            if (rule?.fail) throw new Error("the scripted backend was asked to fail")
            yield* play(rule?.events ?? script.fallback, pace, signal)
        }
    }
}
