// The agent loop: ask the model, run the tools it asks for, and ask again, until it answers without a tool. The same
// loop as server/python/agent.py; read that file's opening comment for the picture.
//
// It works with any adapter in adapters/: an adapter turns the conversation into one provider's format and streams the
// answer back as protocol events. Tools are plain functions.

import { applyEvent, approvalRequest, beginReply, notice, toolResult } from "./agentic-protocol.js"

/** @typedef {import("./agentic-protocol.js").ChatEvent} ChatEvent */
/** @typedef {import("./agentic-protocol.js").ChatRequest} ChatRequest */
/** @typedef {import("./agentic-protocol.js").Message} Message */

/**
 * A function the model may call. `inputSchema` is a JSON Schema for its arguments: the model reads it, and the loop
 * checks every call against it before running anything. Set `needsApproval` for anything that changes, sends, buys or
 * deletes: a person must allow each call.
 *
 * @typedef {{
 *     name: string;
 *     description: string;
 *     inputSchema: Record<string, any>;
 *     run: (input: any) => unknown;
 *     needsApproval?: boolean;
 *     approvalReason?: string
 * }} Tool
 */

/**
 * What every adapter provides. `turn` gets the conversation, whose last message is the reply being built, and streams
 * events: text and reasoning as the model writes, a tool.call for each tool it wants, and optionally a state event.
 *
 * @typedef {{ turn: (messages: Message[], tools: Tool[]) => AsyncIterable<ChatEvent> }} Model
 */

export const DECLINED = "The person declined this tool call."

/** @type {Record<string, (value: unknown) => boolean>} */
const TYPES = {
    string: (v) => typeof v === "string",
    integer: (v) => Number.isInteger(v),
    number: (v) => typeof v === "number" && Number.isFinite(v),
    boolean: (v) => typeof v === "boolean",
    array: (v) => Array.isArray(v),
    object: (v) => typeof v === "object" && v !== null && !Array.isArray(v)
}

/**
 * What is wrong with a tool call's arguments, or null when they fit the schema. Covers what tool schemas use in
 * practice: types, required properties and enums. Never run a tool on arguments you have not checked.
 *
 * @param {Record<string, any>} schema
 * @param {any} value
 * @param {string} [where]
 * @returns {string | null}
 */
export function checkInput(schema, value, where = "input") {
    const check = TYPES[schema.type]
    if (check && !check(value)) return `${where} should be a ${schema.type}`
    if (Array.isArray(schema.enum) && !schema.enum.includes(value)) return `${where} should be one of ${JSON.stringify(schema.enum)}`
    if (schema.type === "object" && TYPES.object?.(value)) {
        for (const name of schema.required ?? []) if (!(name in value)) return `${where}.${name} is missing`
        for (const [name, sub] of Object.entries(schema.properties ?? {})) {
            const problem = name in value ? checkInput(sub, value[name], `${where}.${name}`) : null
            if (problem) return problem
        }
    }
    if (schema.type === "array" && Array.isArray(value) && schema.items) {
        for (const [n, item] of value.entries()) {
            const problem = checkInput(schema.items, item, `${where}[${n}]`)
            if (problem) return problem
        }
    }
    return null
}

/**
 * Runs a tool and reports its result. A tool that throws becomes an error result the model can read and react to.
 *
 * @param {Tool} tool
 * @param {string} id
 * @param {unknown} input
 * @returns {Promise<ChatEvent>}
 */
async function runTool(tool, id, input) {
    try {
        const output = await tool.run(input)
        JSON.stringify(output) // fail here, clearly, rather than later while streaming
        return toolResult(id, output)
    } catch (problem) {
        return toolResult(id, problem instanceof Error ? `${problem.name}: ${problem.message}` : String(problem), { isError: true })
    }
}

/**
 * Answers one request, yielding every event of the answer in order. `maxSteps` caps how many times the model is asked
 * in one answer, so a model that keeps calling tools cannot run up an unbounded bill.
 *
 * @param {ChatRequest} request
 * @param {Model} model
 * @param {Tool[]} tools
 * @param {{ maxSteps?: number }} [options]
 * @returns {AsyncGenerator<ChatEvent>}
 */
export async function* runAgent(request, model, tools, { maxSteps = 8 } = {}) {
    let { history, reply } = beginReply(request)
    const byName = new Map(tools.map((tool) => [tool.name, tool]))
    /** Every event also updates the reply the server keeps, so the next model step sees what happened. @param {ChatEvent} event */
    const emit = (event) => ((reply = applyEvent(reply, event)), event)
    const waiting = () => reply.parts.some((p) => p.type === "tool_call" && p.status === "awaiting_approval")

    const input = request.input
    if (input.type === "approval") {
        const call = /** @type {import("../../client/core/protocol.js").ToolCallPart} */ (reply.parts.find((p) => p.type === "tool_call" && p.id === input.tool_call_id))
        const tool = byName.get(call.name)
        if (!input.approved) yield emit(toolResult(call.id, DECLINED, { isError: true }))
        else if (!tool) yield emit(toolResult(call.id, `There is no tool called ${call.name}.`, { isError: true }))
        else yield emit(await runTool(tool, call.id, call.input))
        // Several calls can wait at once. The model continues only when every one has an answer.
        if (waiting()) return
    }

    for (let step = 0; step < maxSteps; step++) {
        /** @type {Extract<ChatEvent, { type: "tool.call" }>[]} */
        const calls = []
        for await (const event of model.turn([...history, reply], tools)) {
            yield emit(event)
            if (event.type === "tool.call") calls.push(event)
        }
        if (calls.length === 0) return // the model answered without a tool: the answer is complete

        for (const call of calls) {
            const tool = byName.get(call.name)
            const problem = tool ? checkInput(tool.inputSchema, call.input) : `There is no tool called ${call.name}.`
            if (problem) yield emit(toolResult(call.id, `Invalid call: ${problem}`, { isError: true }))
            else if (tool?.needsApproval) yield emit(approvalRequest(call.id, tool.approvalReason))
            else if (tool) yield emit(await runTool(tool, call.id, call.input))
        }
        if (waiting()) return // the stream ends here; the person's answer comes back as a new request
    }
    yield emit(notice("info", "Stopped to check in", { body: `I used tools ${maxSteps} times in a row without finishing. Ask me to continue if you want me to keep going.` }))
}
