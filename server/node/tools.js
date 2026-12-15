// Two example tools: one that only reads, and one that changes something and so needs a person's approval. Replace
// them with your own.

/** @typedef {import("./agent.js").Tool} Tool */

/** Stands in for a database. It lives in memory, so it is shared by every visitor and emptied on restart. */
const notes = /** @type {string[]} */ ([])

/** @type {Tool[]} */
export const EXAMPLE_TOOLS = [
    {
        name: "get_time",
        description: "Get the current date and time in a time zone.",
        inputSchema: {
            type: "object",
            properties: { timezone: { type: "string", description: "An IANA time zone name, such as 'Europe/London'." } },
            required: []
        },
        run({ timezone = "UTC" }) {
            const now = new Date()
            // Throws a RangeError for an unknown zone, which the loop reports to the model as a failed call.
            const time = now.toLocaleTimeString("en-GB", { timeZone: timezone, hour: "2-digit", minute: "2-digit" })
            const date = now.toLocaleDateString("en-GB", { timeZone: timezone, dateStyle: "full" })
            return { time, date, timezone }
        }
    },
    {
        name: "save_note",
        description: "Save a short note for the person.",
        inputSchema: { type: "object", properties: { text: { type: "string", description: "The note to save." } }, required: ["text"] },
        run({ text }) {
            notes.push(text)
            return { saved: true, notes: notes.length }
        },
        needsApproval: true,
        approvalReason: "This saves a note to your notes."
    }
]
