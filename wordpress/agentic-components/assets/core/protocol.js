// The protocol's shapes, as JSDoc types. They describe the same JSON as protocol/schema.json, so editors and the
// TypeScript checker can catch a misspelled field in plain JavaScript. Nothing here runs: it is only types.
//
// Read protocol/README.md first. This file is the same contract, written for JavaScript.

/**
 * @typedef {{ type: "text"; text: string }} TextPart
 * @typedef {{ type: "reasoning"; text: string }} ReasoningPart
 * @typedef {"running" | "awaiting_approval" | "done" | "error" | "denied"} ToolStatus
 * @typedef {{
 *     type: "tool_call"; id: string; name: string; input: unknown; status: ToolStatus;
 *     output?: unknown; approval_reason?: string | undefined
 * }} ToolCallPart
 * @typedef {{ type: "citation"; title: string; detail?: string | undefined; url?: string | undefined }} CitationPart
 * @typedef {"info" | "warning" | "urgent"} NoticeLevel
 * @typedef {{ label: string; detail?: string | undefined; href?: string | undefined }} NoticeAction
 * @typedef {{ type: "notice"; level: NoticeLevel; title: string; body?: string | undefined; actions?: NoticeAction[] | undefined }} NoticePart
 * @typedef {{ type: "suggestions"; items: string[] }} SuggestionsPart
 * @typedef {{ type: "error"; message: string }} ErrorPart
 * @typedef {TextPart | ReasoningPart | ToolCallPart | CitationPart | NoticePart | SuggestionsPart | ErrorPart} Part
 */

/**
 * @typedef {"streaming" | "done" | "stopped" | "error"} MessageStatus
 * @typedef {{
 *     id: string;
 *     role: "user" | "assistant";
 *     parts: Part[];
 *     status?: MessageStatus | undefined;
 *     state?: unknown
 * }} Message
 */

/**
 * @typedef {{ type: "text"; text: string }} TextInput
 * @typedef {{ type: "approval"; tool_call_id: string; approved: boolean }} ApprovalInput
 * @typedef {TextInput | ApprovalInput} Input
 * @typedef {{ messages: Message[]; input: Input }} ChatRequest
 */

/**
 * @typedef {{ type: "text.delta"; text: string }} TextDeltaEvent
 * @typedef {{ type: "reasoning.delta"; text: string }} ReasoningDeltaEvent
 * @typedef {{ type: "tool.call"; id: string; name: string; input: unknown }} ToolCallEvent
 * @typedef {{ type: "approval.request"; tool_call_id: string; reason?: string | undefined }} ApprovalRequestEvent
 * @typedef {{ type: "tool.result"; tool_call_id: string; output: unknown; is_error?: boolean | undefined }} ToolResultEvent
 * @typedef {{ type: "citation"; title: string; detail?: string | undefined; url?: string | undefined }} CitationEvent
 * @typedef {{ type: "notice"; level: NoticeLevel; title: string; body?: string | undefined; actions?: NoticeAction[] | undefined }} NoticeEvent
 * @typedef {{ type: "suggestions"; items: string[] }} SuggestionsEvent
 * @typedef {{ type: "state"; data: unknown }} StateEvent
 * @typedef {{ type: "error"; message: string }} ErrorEvent
 * @typedef {{ type: "done" }} DoneEvent
 * @typedef {TextDeltaEvent | ReasoningDeltaEvent | ToolCallEvent | ApprovalRequestEvent | ToolResultEvent
 *     | CitationEvent | NoticeEvent | SuggestionsEvent | StateEvent | ErrorEvent | DoneEvent} ChatEvent
 */

/**
 * A transport is how a conversation reaches a backend: anything that takes a request and gives back the events of the
 * answer. `httpTransport` speaks the protocol over HTTP; `scriptedTransport` answers from a script with no server.
 * Throwing (or rejecting) means the answer failed. `signal` is aborted when the person stops the answer.
 *
 * @typedef {{
 *     send: (request: ChatRequest & { signal: AbortSignal }) => AsyncIterable<ChatEvent>
 * }} Transport
 */

/**
 * How a chat presents itself. Every field is optional. The web component and the React components read the same
 * object, and a server can return one from GET /chat/config.
 *
 * @typedef {{
 *     title?: string | undefined;
 *     subtitle?: string | undefined;
 *     logoUrl?: string | undefined;
 *     theme?: { accent?: string | undefined; scheme?: "light" | "dark" | "auto" | undefined };
 *     welcome?: { title?: string | undefined; body?: string | undefined; suggestions?: string[] | undefined };
 *     banner?: { text: string; level?: NoticeLevel | undefined };
 *     footer?: string | undefined;
 *     composer?: { placeholder?: string | undefined; hint?: string | undefined; maxLength?: number | undefined };
 *     linkHosts?: string[]
 * }} ChatConfig
 */

export {}
