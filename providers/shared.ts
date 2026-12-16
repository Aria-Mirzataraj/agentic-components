// The pieces every provider file uses. Copy this file along with the provider you pick.

/** One chat message, in the format OpenAI made standard. A conversation is an array of these. */
export type Message = { role: "system" | "user" | "assistant"; content: string }

/** What every provider file exports: give it the conversation, get the answer back in small pieces of text. */
export type Provider = (messages: Message[]) => AsyncIterable<string>

/** Sends a JSON request. Returns the response, or throws with the provider's own explanation of what went wrong. */
export async function post(url: string, headers: Record<string, string>, body: unknown): Promise<Response> {
    const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify(body)
    })
    if (!response.ok) throw new Error(`${new URL(url).host} answered ${response.status}: ${await response.text()}`)
    return response
}

/**
 * Reads a streamed answer and gives you each piece as a JavaScript object.
 *
 * Providers stream in one of two ways, and this reads both:
 *   - one JSON object per line (Ollama)
 *   - "Server-Sent Events": the same thing with "data: " in front of each object (OpenAI, Claude, Gemini)
 */
export async function* streamedObjects(response: Response): AsyncGenerator<any> {
    const decoder = new TextDecoder()
    let unfinished = ""
    for await (const chunk of response.body!) {
        // A chunk can stop in the middle of a line, so the last line waits here until the rest of it arrives.
        const lines = (unfinished + decoder.decode(chunk, { stream: true })).split("\n")
        unfinished = lines.pop()!
        for (const line of lines) {
            const json = line.replace(/^data:/, "").trim()
            if (json.startsWith("{")) yield JSON.parse(json)
        }
    }
    if (unfinished.trim().startsWith("{")) yield JSON.parse(unfinished)
}

/**
 * Separates the system messages from the rest. OpenAI and Ollama keep the system prompt inside the list;
 * Claude and Gemini want it in a field of its own.
 */
export function splitSystem(messages: Message[]): { system: string; conversation: Message[] } {
    return {
        system: messages.filter((message) => message.role === "system").map((message) => message.content).join("\n\n"),
        conversation: messages.filter((message) => message.role !== "system")
    }
}
