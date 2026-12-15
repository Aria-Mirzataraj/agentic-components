// <agentic-chat>: a complete chat as a custom element, in plain JavaScript with no build step and no framework. It
// works in any page that can load a script: static HTML, WordPress, Django or Rails templates, or inside a React or
// Vue app.
//
//     <script type="module" src="./web-component/agentic-chat.js"></script>
//     <agentic-chat endpoint="/chat" style="--ac-accent: teal"></agentic-chat>
//
// The conversation logic lives in ../core; this file only draws it. It renders into a shadow root, a private DOM
// tree that the page's CSS cannot reach into, so a website's theme cannot break the chat and the chat's styles cannot
// leak out. Colours still come through, because CSS custom properties (--ac-accent and the rest) do cross into it.
//
// Each kind of message part is drawn by one function in `defaultRenderers`. To change how a part looks, or to draw a
// new kind of part, set `element.renderers = { notice: myNotice }`.

import { createChat } from "../core/chat.js"
import { pendingApprovals } from "../core/conversation.js"
import { httpTransport } from "../core/transports.js"
import { renderMarkdown } from "./markdown.js"

/** @typedef {import("../core/protocol.js").Part} Part */
/** @typedef {import("../core/protocol.js").Message} Message */
/** @typedef {import("../core/protocol.js").ChatConfig} ChatConfig */
/** @typedef {import("../core/protocol.js").Transport} Transport */
/** @typedef {import("../core/chat.js").Chat} Chat */
/** @typedef {import("../core/chat.js").Guard} Guard */

/**
 * What a part renderer is given besides the part itself.
 *
 * @typedef {{
 *     message: Message;
 *     latest: boolean;
 *     busy: boolean;
 *     chat: Chat;
 *     config: ChatConfig
 * }} RenderContext
 * `latest` is true for the newest message while no answer is running: only it offers suggestions and retries.
 *
 * @typedef {(part: any, context: RenderContext) => Node | null} PartRenderer
 */

// ------------------------------------------------------------------------------------------------------- helpers

/**
 * Creates an element. Children are nodes or strings; strings become text nodes, never HTML, so nothing passed in here
 * can inject markup.
 *
 * @param {string} tag
 * @param {Record<string, string | boolean | ((event: Event) => void) | undefined>} [attributes]
 * @param {(Node | string | null | undefined | false)[]} children
 * @returns {HTMLElement}
 */
export function h(tag, attributes = {}, ...children) {
    const element = document.createElement(tag)
    for (const [name, value] of Object.entries(attributes)) {
        if (value === undefined || value === false) continue
        if (typeof value === "function") element.addEventListener(name.replace(/^on/, ""), value)
        else if (value === true) element.setAttribute(name, "")
        else element.setAttribute(name, value)
    }
    for (const child of children) if (child !== null && child !== undefined && child !== false) element.append(child)
    return element
}

/** Small line icons, drawn as SVG so they need no icon font or image. */
const ICONS = {
    send: "M12 19V5M5 12l7-7 7 7",
    stop: "M7 7h10v10H7z",
    reset: "M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5",
    tool: "M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z",
    source: "M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8zM14 3v5h5",
    alert: "M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z",
    spark: "M12 3l1.9 5.8L20 10.7l-5.9 1.9L12 18.4l-2.1-5.8L4 10.7l6.1-1.9z"
}

/** @param {keyof typeof ICONS} name */
function icon(name) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg")
    svg.setAttribute("viewBox", "0 0 24 24")
    svg.setAttribute("aria-hidden", "true")
    svg.classList.add("ac-icon")
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path")
    path.setAttribute("d", ICONS[name])
    svg.append(path)
    return svg
}

/** A notice action may link only to https, tel or mailto addresses. */
const safeHref = (/** @type {string | undefined} */ href) => (href !== undefined && /^(https:|tel:|mailto:)/i.test(href) ? href : undefined)

/** @param {unknown} value */
const pretty = (value) => (typeof value === "string" ? value : JSON.stringify(value, null, 2))

const TOOL_STATUS = {
    running: "Running…",
    awaiting_approval: "Needs your approval",
    done: "Done",
    error: "Failed",
    denied: "Declined"
}

// --------------------------------------------------------------------------------------------------- part renderers

/** @type {Record<string, PartRenderer>} */
export const defaultRenderers = {
    text(part, { config }) {
        return h("div", { class: "ac-bubble ac-markdown" }, renderMarkdown(part.text, { linkHosts: config.linkHosts ?? [] }))
    },

    reasoning(part, { message }) {
        // Open while it is still being written, so the person sees that something is happening.
        const streaming = message.status === "streaming" && message.parts.at(-1) === part
        return h("details", { class: "ac-reasoning", open: streaming }, h("summary", {}, "Reasoning"), h("p", {}, part.text))
    },

    tool_call(part, { chat, busy }) {
        const waiting = part.status === "awaiting_approval"
        return h(
            "div",
            { class: "ac-tool", "data-status": part.status },
            h(
                "div",
                { class: "ac-tool-head" },
                icon("tool"),
                h("span", { class: "ac-tool-name" }, part.name),
                h("span", { class: "ac-tool-status", role: "status" }, TOOL_STATUS[/** @type {keyof typeof TOOL_STATUS} */ (part.status)] ?? part.status)
            ),
            waiting && part.approval_reason ? h("p", { class: "ac-tool-reason" }, part.approval_reason) : null,
            h(
                "details",
                { class: "ac-tool-details" },
                h("summary", {}, "Details"),
                h("p", { class: "ac-label" }, "Input"),
                h("pre", {}, pretty(part.input)),
                part.output === undefined ? null : h("p", { class: "ac-label" }, "Output"),
                part.output === undefined ? null : h("pre", {}, pretty(part.output))
            ),
            waiting
                ? h(
                      "div",
                      { class: "ac-tool-actions" },
                      h("button", { type: "button", class: "ac-button ac-primary", disabled: busy, onclick: () => chat.approve(part.id, true) }, "Allow"),
                      h("button", { type: "button", class: "ac-button", disabled: busy, onclick: () => chat.approve(part.id, false) }, "Decline")
                  )
                : null
        )
    },

    citation(part) {
        const label = [h("span", { class: "ac-citation-title" }, part.title), part.detail ? h("span", { class: "ac-citation-detail" }, part.detail) : null]
        const href = part.url?.startsWith("https:") ? part.url : undefined
        const chip = href
            ? h("a", { class: "ac-citation", href, target: "_blank", rel: "noopener noreferrer" }, icon("source"), ...label)
            : h("span", { class: "ac-citation" }, icon("source"), ...label)
        // Citations sit side by side: consecutive "inline" parts are drawn in one row.
        chip.dataset.inline = ""
        return chip
    },

    notice(part) {
        const actions = (part.actions ?? []).map((/** @type {{ label: string; detail?: string; href?: string }} */ action) => {
            const body = [h("span", { class: "ac-action-label" }, action.label), action.detail ? h("span", { class: "ac-action-detail" }, action.detail) : null]
            const href = safeHref(action.href)
            return href ? h("a", { class: "ac-action", href }, ...body) : h("div", { class: "ac-action" }, ...body)
        })
        return h(
            "section",
            // An urgent notice interrupts a screen reader; the others wait their turn.
            { class: "ac-notice", "data-level": part.level, role: part.level === "urgent" ? "alert" : "note" },
            h("div", { class: "ac-notice-head" }, icon("alert"), h("h3", {}, part.title)),
            part.body ? h("p", {}, part.body) : null,
            actions.length > 0 ? h("div", { class: "ac-actions" }, ...actions) : null
        )
    },

    suggestions(part, { latest, message, chat }) {
        if (!latest || message.status !== "done") return null
        return h(
            "div",
            { class: "ac-suggestions" },
            ...part.items.map((/** @type {string} */ item) => h("button", { type: "button", class: "ac-chip", onclick: () => chat.send(item) }, item))
        )
    },

    error(part, { latest, chat }) {
        return h(
            "div",
            { class: "ac-error", role: "alert" },
            icon("alert"),
            h("span", {}, part.message),
            latest ? h("button", { type: "button", class: "ac-button", onclick: () => chat.retry() }, "Try again") : null
        )
    }
}

// -------------------------------------------------------------------------------------------------------- element

/** The element's stylesheets, found relative to this file wherever it is served from: the shared tokens, then its own. */
const STYLES = [new URL("../tokens.css", import.meta.url).href, new URL("./agentic-chat.css", import.meta.url).href]

export class AgenticChat extends HTMLElement {
    static observedAttributes = ["endpoint", "config", "scheme"]

    /** @type {ChatConfig} */
    #config = {}
    /** @type {Transport | null} */
    #transport = null
    /** @type {Guard[]} */
    #guards = []
    /** @type {Record<string, PartRenderer>} */
    #renderers = {}
    /** @type {Chat | null} */
    #chat = null
    #unsubscribe = () => {}
    /** Drawn messages, so only the ones that changed are drawn again. @type {Map<string, { message: Message; latest: boolean; node: HTMLElement }>} */
    #drawn = new Map()
    /** @type {Record<string, HTMLElement>} */
    #parts = {}
    #media = window.matchMedia("(prefers-color-scheme: dark)")

    constructor() {
        super()
        this.attachShadow({ mode: "open" })
    }

    /** The conversation and its actions, for pages that want to drive the chat from outside. */
    get chat() {
        return this.#ensureChat()
    }

    /** How the chat presents itself. Also settable as JSON in the `config` attribute. */
    get config() {
        return this.#config
    }
    set config(value) {
        this.#config = value ?? {}
        this.#build()
    }

    /** Where answers come from. Overrides the `endpoint` attribute. @param {Transport | null} value */
    set transport(value) {
        this.#transport = value
        this.#restart()
    }

    /** Checks on what the person types, run in the page before the server answers. @param {Guard[] | null} value */
    set guards(value) {
        this.#guards = value ?? []
        this.#restart()
    }

    /** Replacement renderers for any part type, by `part.type`. @param {Record<string, PartRenderer> | null} value */
    set renderers(value) {
        this.#renderers = value ?? {}
        this.#drawn.clear()
        this.#draw()
    }

    connectedCallback() {
        // A page can set properties before this script has loaded, on what is then still a plain element. Those
        // values sit on the element itself and would hide the setters above, so they are taken off and set again.
        const self = /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (this))
        for (const name of ["config", "transport", "guards", "renderers"]) {
            if (!Object.hasOwn(this, name)) continue
            const value = self[name]
            delete self[name]
            self[name] = value
        }
        this.#media.addEventListener("change", this.#applyScheme)
        this.#build()
    }

    disconnectedCallback() {
        this.#media.removeEventListener("change", this.#applyScheme)
        this.#unsubscribe()
        this.#chat?.stop()
    }

    /**
     * @param {string} name
     * @param {string | null} _old
     * @param {string | null} value
     */
    attributeChangedCallback(name, _old, value) {
        if (name === "config") {
            try {
                this.#config = value ? JSON.parse(value) : {}
            } catch {
                console.error("<agentic-chat>: the config attribute is not valid JSON")
            }
            this.#build()
        } else if (name === "endpoint") this.#restart()
        else this.#applyScheme()
    }

    #ensureChat() {
        if (this.#chat) return this.#chat
        const endpoint = this.getAttribute("endpoint")
        const transport = this.#transport ?? (endpoint ? httpTransport({ url: endpoint }) : null)
        if (!transport) throw new Error("<agentic-chat> needs an endpoint attribute or a transport property")
        this.#chat = createChat({ transport, guards: this.#guards })
        this.#unsubscribe = this.#chat.subscribe(() => this.#draw())
        return this.#chat
    }

    /** A new transport or guards means a new conversation. */
    #restart() {
        this.#unsubscribe()
        this.#chat?.stop()
        this.#chat = null
        this.#drawn.clear()
        if (this.isConnected) this.#build()
    }

    #applyScheme = () => {
        const root = this.#parts.root
        if (!root) return
        const scheme = this.getAttribute("scheme") ?? this.#config.theme?.scheme ?? "auto"
        root.classList.toggle("dark", scheme === "dark" || (scheme === "auto" && this.#media.matches))
        const accent = this.#config.theme?.accent
        if (accent) root.style.setProperty("--ac-accent", accent)
    }

    /** Draws the frame: header, banner, conversation area, composer and footer. The messages are drawn by #draw. */
    #build() {
        if (!this.isConnected || !this.shadowRoot) return
        if (!this.#transport && !this.getAttribute("endpoint")) return
        const config = this.#config
        const chat = this.#ensureChat()
        const textarea = /** @type {HTMLTextAreaElement} */ (
            h("textarea", {
                rows: "1",
                "aria-label": "Your message",
                placeholder: config.composer?.placeholder ?? "Ask anything…",
                maxlength: String(config.composer?.maxLength ?? 4000)
            })
        )
        const submit = () => {
            if (chat.send(textarea.value)) {
                textarea.value = ""
                textarea.style.height = ""
            }
        }
        textarea.addEventListener("keydown", (event) => {
            // Enter sends, Shift+Enter adds a line, and nothing happens mid-composition (Japanese, Chinese input).
            if (event.key !== "Enter" || event.shiftKey || event.isComposing) return
            event.preventDefault()
            submit()
        })
        textarea.addEventListener("input", () => {
            // Grows with its text, up to a limit set in CSS.
            textarea.style.height = "auto"
            textarea.style.height = `${textarea.scrollHeight}px`
        })

        const action = h("button", { type: "submit", class: "ac-send", "aria-label": "Send" }, icon("send"))
        const reset = h("button", { type: "button", class: "ac-header-button", hidden: true, onclick: () => chat.reset() }, icon("reset"), "New chat")
        const thread = h("div", { class: "ac-thread" })
        const log = h("div", { class: "ac-log", role: "log", "aria-label": "Conversation", "aria-live": "polite" }, thread)
        const hint = h("p", { class: "ac-hint" }, config.composer?.hint ?? "")
        const form = h(
            "form",
            {
                class: "ac-composer",
                onsubmit: (event) => {
                    event.preventDefault()
                    if (chat.getState().busy) chat.stop()
                    else submit()
                }
            },
            h("div", { class: "ac-input" }, textarea, action),
            hint
        )

        const root = h(
            "div",
            { class: "agentic", part: "root" },
            h(
                "header",
                { class: "ac-header" },
                h("span", { class: "ac-mark", "aria-hidden": "true" }, config.logoUrl ? h("img", { src: config.logoUrl, alt: "" }) : icon("spark")),
                h("div", { class: "ac-titles" }, h("h2", {}, config.title ?? "Assistant"), config.subtitle ? h("p", {}, config.subtitle) : null),
                reset
            ),
            config.banner ? h("p", { class: "ac-banner", role: "note", "data-level": config.banner.level ?? "info" }, config.banner.text) : null,
            log,
            form,
            config.footer ? h("p", { class: "ac-footer" }, config.footer) : null
        )
        this.#parts = { root, thread, log, action, reset, textarea, hint }
        this.#drawn.clear()
        this.shadowRoot.replaceChildren(...STYLES.map((href) => h("link", { rel: "stylesheet", href })), root)
        this.#applyScheme()
        this.#draw()
    }

    /** Draws the conversation. Called on every change; only messages that changed are drawn again. */
    #draw() {
        const { thread, log, action, reset, hint } = this.#parts
        const textarea = /** @type {HTMLTextAreaElement | undefined} */ (this.#parts.textarea)
        const chat = this.#chat
        if (!thread || !log || !action || !reset || !textarea || !hint || !chat) return
        const { messages, busy } = chat.getState()
        const config = this.#config
        // Keep following the answer only if the person was already at the bottom: never pull them away from reading.
        const following = log.scrollHeight - log.scrollTop - log.clientHeight < 48

        if (messages.length === 0) {
            this.#drawn.clear()
            thread.replaceChildren(this.#welcome())
        } else {
            const newest = messages.at(-1)
            const nodes = messages.map((message) => {
                const latest = message === newest && !busy
                const drawn = this.#drawn.get(message.id)
                if (drawn && drawn.message === message && drawn.latest === latest) return drawn.node
                const node = this.#message(message, { message, latest, busy, chat, config })
                this.#drawn.set(message.id, { message, latest, node })
                return node
            })
            for (const id of this.#drawn.keys()) if (!messages.some((m) => m.id === id)) this.#drawn.delete(id)
            // Replace only the nodes that moved or changed; untouched ones stay, with their open <details> and selection.
            nodes.forEach((node, n) => {
                if (thread.children[n] !== node) thread.children[n] ? thread.children[n].replaceWith(node) : thread.append(node)
            })
            while (thread.children.length > nodes.length) thread.lastElementChild?.remove()
        }

        const waiting = pendingApprovals(messages).length > 0
        action.replaceChildren(icon(busy ? "stop" : "send"))
        action.setAttribute("aria-label", busy ? "Stop the answer" : "Send")
        action.classList.toggle("ac-busy", busy)
        textarea.disabled = waiting
        hint.textContent = waiting ? "Allow or decline the request above to continue." : (config.composer?.hint ?? "")
        reset.hidden = messages.length === 0
        log.setAttribute("aria-busy", String(busy))
        if (following) log.scrollTop = log.scrollHeight
    }

    #welcome() {
        const { welcome = {}, logoUrl } = this.#config
        const chat = this.#ensureChat()
        return h(
            "div",
            { class: "ac-welcome" },
            h("span", { class: "ac-mark ac-mark-large", "aria-hidden": "true" }, logoUrl ? h("img", { src: logoUrl, alt: "" }) : icon("spark")),
            h("h3", {}, welcome.title ?? "How can I help?"),
            welcome.body ? h("p", {}, welcome.body) : null,
            welcome.suggestions?.length
                ? h(
                      "div",
                      { class: "ac-welcome-suggestions" },
                      ...welcome.suggestions.map((item) => h("button", { type: "button", class: "ac-card", onclick: () => chat.send(item) }, item))
                  )
                : null
        )
    }

    /**
     * @param {Message} message
     * @param {RenderContext} context
     */
    #message(message, context) {
        if (message.role === "user") {
            const text = message.parts.map((part) => (part.type === "text" ? part.text : "")).join("")
            return h("div", { class: "ac-message ac-user" }, h("div", { class: "ac-bubble" }, text))
        }
        const renderers = { ...defaultRenderers, ...this.#renderers }
        const body = h("div", { class: "ac-parts" })
        /** @type {HTMLElement | null} */
        let row = null
        for (const part of message.parts) {
            const node = renderers[part.type]?.(part, context) ?? null
            if (!node) continue
            // Consecutive parts marked inline (citations) share one wrapping row.
            if (node instanceof HTMLElement && "inline" in node.dataset) {
                row ??= body.appendChild(h("div", { class: "ac-row" }))
                row.append(node)
            } else {
                row = null
                body.append(node)
            }
        }
        if (message.status === "streaming" && message.parts.length === 0)
            body.append(h("div", { class: "ac-typing", role: "status", "aria-label": "Writing an answer" }, h("span"), h("span"), h("span")))
        if (message.status === "stopped") {
            body.append(
                h(
                    "p",
                    { class: "ac-stopped" },
                    "Answer stopped.",
                    context.latest ? h("button", { type: "button", class: "ac-link-button", onclick: () => context.chat.retry() }, "Ask again") : null
                )
            )
        }
        const mark = h("span", { class: "ac-mark ac-mark-small", "aria-hidden": "true" }, this.#config.logoUrl ? h("img", { src: this.#config.logoUrl, alt: "" }) : icon("spark"))
        return h("div", { class: "ac-message ac-assistant" }, mark, body)
    }
}

if (!customElements.get("agentic-chat")) customElements.define("agentic-chat", AgenticChat)
