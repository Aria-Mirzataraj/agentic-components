import type { Reply } from "./message"

/**
 * Makes a `reply` function that asks your server for the answer.
 *
 *   <Chat reply={serverReply("http://localhost:8000/chat")} />
 *
 * It sends    POST {"messages": [...]}
 * and expects the answer as plain text, which it passes on piece by piece as it arrives.
 * server/server.ts in this repository is a server that does exactly that.
 */
export function serverReply(url: string): Reply {
    return async function* (messages) {
        const response = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ messages })
        })
        if (!response.ok || !response.body) throw new Error((await response.text()) || `The server answered ${response.status}.`)
        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
        for (;;) {
            const { done, value } = await reader.read()
            if (done) return
            yield value
        }
    }
}
