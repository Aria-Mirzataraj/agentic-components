/**
 * One chat message, in the format OpenAI made standard. A conversation is an array of these:
 *
 *   [
 *     { role: "system", content: "You are a helpful assistant." },   // instructions for the AI, never shown
 *     { role: "user", content: "Hi" },                               // what the person typed
 *     { role: "assistant", content: "Hello! How can I help?" }       // what the AI answered
 *   ]
 */
export type Message = { role: "system" | "user" | "assistant"; content: string }

/**
 * The function that produces the AI's answer. You write it (or use serverReply.ts), and <Chat> calls it.
 * It receives the whole conversation so far and gives back the next assistant message's text, either
 *
 *   - all at once:      async (messages) => "Hello!"
 *   - or piece by piece: async function* (messages) { yield "Hel"; yield "lo!" }
 */
export type Reply = (messages: Message[]) => Promise<string> | AsyncIterable<string>
