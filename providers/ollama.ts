// Ollama: free models that run on your own computer. No key, and nothing leaves your machine.
// The request is explained in README.md, under "Ollama".
import { post, streamedObjects, type Message } from "./shared.ts"

const URL = process.env.OLLAMA_URL ?? "http://localhost:11434"
const MODEL = process.env.MODEL ?? "llama3.2"

export async function* ollama(messages: Message[]): AsyncGenerator<string> {
    const response = await post(`${URL}/api/chat`, {}, { model: MODEL, messages }) // it streams unless told not to
    for await (const event of streamedObjects(response)) {
        if (event.error) throw new Error(event.error)
        if (event.message?.content) yield event.message.content
    }
}
