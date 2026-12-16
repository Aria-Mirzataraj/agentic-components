// OpenAI, and the many services that copied its format (set OPENAI_BASE_URL to use one of those).
// The request is explained in README.md, under "OpenAI".
import { post, streamedObjects, type Message } from "./shared.ts"

const URL = process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1"
const MODEL = process.env.MODEL ?? "gpt-6.2-sol"

export async function* openai(messages: Message[]): AsyncGenerator<string> {
    const response = await post(
        `${URL}/chat/completions`,
        { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
        { model: MODEL, messages, stream: true } // our messages are already in OpenAI's format
    )
    for await (const event of streamedObjects(response)) {
        const text = event.choices?.[0]?.delta?.content
        if (text) yield text
    }
}
