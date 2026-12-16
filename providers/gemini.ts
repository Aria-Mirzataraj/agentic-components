// Gemini, by Google. The request is explained in README.md, under "Gemini".
import { post, splitSystem, streamedObjects, type Message } from "./shared.ts"

const MODEL = process.env.MODEL ?? "gemini-4-hydrogen"

export async function* gemini(messages: Message[]): AsyncGenerator<string> {
    const { system, conversation } = splitSystem(messages)
    const response = await post(
        `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:streamGenerateContent?alt=sse`,
        { "x-goog-api-key": process.env.GEMINI_API_KEY ?? "" },
        {
            ...(system && { system_instruction: { parts: [{ text: system }] } }),
            // Gemini says "contents" for messages, "parts" for content, and "model" for assistant.
            contents: conversation.map((message) => ({
                role: message.role === "assistant" ? "model" : "user",
                parts: [{ text: message.content }]
            }))
        }
    )
    for await (const event of streamedObjects(response)) {
        for (const part of event.candidates?.[0]?.content?.parts ?? []) {
            if (part.text && !part.thought) yield part.text // "thought" parts are the model's notes to itself
        }
    }
}
