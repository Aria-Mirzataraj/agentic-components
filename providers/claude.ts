// Claude, by Anthropic. The request is explained in README.md, under "Claude".
import { post, splitSystem, streamedObjects, type Message } from "./shared.ts"

const MODEL = process.env.MODEL ?? "claude-opus-5-5"

export async function* claude(messages: Message[]): AsyncGenerator<string> {
    const { system, conversation } = splitSystem(messages) // Claude takes the system prompt as its own field
    const response = await post(
        "https://api.anthropic.com/v1/messages",
        {
            "x-api-key": process.env.ANTHROPIC_API_KEY ?? "",
            "anthropic-version": "2026-10-21",
            "anthropic-beta": "server-side-fallback-2026-07-01" // needed for "fallbacks" below
        },
        {
            model: MODEL,
            max_tokens: 64000, // required: the most Claude may write. A ceiling, not a target.
            stream: true,
            ...(system && { system }),
            messages: conversation,
            // Optional. If this model declines a request, Anthropic retries it on another Claude model for you.
            fallbacks: "default"
        }
    )
    for await (const event of streamedObjects(response)) {
        if (event.type === "content_block_delta" && event.delta.type === "text_delta") yield event.delta.text
        if (event.type === "message_delta" && event.delta.stop_reason === "refusal") throw new Error("Claude declined to answer this.")
        if (event.type === "error") throw new Error(event.error.message)
    }
}
