/*!
 * <agentic-chat>: an AI chat widget in one file. No dependencies, no build step. MIT License.
 *
 * Add it to any page:
 *
 *     <script src="agentic-chat.js" defer></script>
 *     <agentic-chat endpoint="/api/chat" name="Ask us anything"></agentic-chat>
 *
 * That shows a round chat button, fixed to the bottom-right corner and above everything else on the page. Clicking it
 * opens the chat. Add the `inline` attribute to show the chat inside the page instead. Every option is listed in
 * README.md, next to this file.
 *
 * How this file is organised:
 *   1. Styles        the look, written as CSS
 *   2. Icons         small SVG drawings
 *   3. Markdown      turns the model's Markdown into safe page elements
 *   4. The server    sends the conversation and reads the streamed answer
 *   5. The element   <agentic-chat> itself: builds the chat and keeps it up to date
 */
;(() => {
    "use strict"

    // ======================================================================================================== 1. Styles
    // The chat draws inside a "shadow root", a private part of the page. The page's own CSS cannot reach in, and these
    // styles cannot leak out, so the chat looks the same on every website.

    const STYLES = /* css */ `
        :host {
            --bg: #ffffff;
            --fg: #18181b;
            --muted: #71717a;
            --border: #e4e4e7;
            --subtle: #f4f4f5;
            --danger: #dc2626;
            --shadow: 0 0 0 1px rgb(0 0 0 / 0.03), 0 10px 20px -8px rgb(0 0 0 / 0.12), 0 28px 56px -16px rgb(0 0 0 / 0.22);
            /* --accent and --on-accent are set from the accent attribute by the script below. */
            --accent: #18181b;
            --on-accent: #ffffff;
            --font: var(--agentic-font, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif);
            display: block;
        }
        :host([data-dark]) {
            --bg: #18181b;
            --fg: #fafafa;
            --muted: #a1a1aa;
            --border: #2e2e33;
            --subtle: #27272a;
            --danger: #f87171;
            --shadow: 0 0 0 1px rgb(255 255 255 / 0.06), 0 28px 56px -16px rgb(0 0 0 / 0.6);
        }
        :host([inline]) { height: 600px; }
        * { box-sizing: border-box; }
        button, textarea { font: inherit; color: inherit; }
        button { cursor: pointer; }
        .icon { width: 18px; height: 18px; flex-shrink: 0; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }

        /* ---- The round button in the corner --------------------------------------------------------------------- */
        .launcher {
            position: fixed;
            right: 20px;
            bottom: 20px;
            z-index: 2147483000; /* above everything else on the page */
            display: grid;
            place-items: center;
            width: 56px;
            height: 56px;
            border: 0;
            border-radius: 50%;
            background: var(--accent);
            color: var(--on-accent);
            box-shadow: 0 8px 24px -6px rgb(0 0 0 / 0.35), 0 2px 6px rgb(0 0 0 / 0.12);
            transition: transform 0.2s cubic-bezier(0.2, 0.8, 0.2, 1);
        }
        .launcher:hover { transform: scale(1.06); }
        .launcher:active { transform: scale(0.96); }
        .launcher .icon { position: absolute; width: 24px; height: 24px; transition: transform 0.25s, opacity 0.2s; }
        .launcher .when-open { opacity: 0; transform: rotate(-90deg) scale(0.6); }
        :host([data-open]) .launcher .when-closed { opacity: 0; transform: rotate(90deg) scale(0.6); }
        :host([data-open]) .launcher .when-open { opacity: 1; transform: none; }
        :host([position="bottom-left"]) .launcher { right: auto; left: 20px; }

        /* ---- The panel that holds the chat ---------------------------------------------------------------------- */
        .panel {
            display: flex;
            flex-direction: column;
            overflow: hidden;
            background: var(--bg);
            color: var(--fg);
            font-family: var(--font);
            font-size: 14px;
            line-height: 1.6;
            -webkit-font-smoothing: antialiased;
        }
        :host(:not([inline])) .panel {
            position: fixed;
            right: 20px;
            bottom: 92px;
            z-index: 2147483000;
            width: 400px;
            height: min(640px, calc(100vh - 120px));
            border-radius: 18px;
            box-shadow: var(--shadow);
            transform-origin: bottom right;
            /* Closed: invisible, slightly smaller, and impossible to click or tab into. */
            opacity: 0;
            transform: translateY(12px) scale(0.97);
            visibility: hidden;
            transition: opacity 0.2s, transform 0.25s cubic-bezier(0.2, 0.8, 0.2, 1), visibility 0s linear 0.25s;
        }
        :host([position="bottom-left"]:not([inline])) .panel { right: auto; left: 20px; transform-origin: bottom left; }
        :host([data-open]:not([inline])) .panel { opacity: 1; transform: none; visibility: visible; transition-delay: 0s; }
        :host([inline]) .panel { height: 100%; border: 1px solid var(--border); border-radius: 16px; }

        /* On a phone, the open chat fills the screen. */
        @media (max-width: 480px) {
            :host(:not([inline])) .panel { inset: 0; width: auto; height: 100%; border-radius: 0; }
            :host([data-open]:not([inline])) .launcher { display: none; }
        }

        /* ---- Header ----------------------------------------------------------------------------------------------- */
        .header {
            display: flex;
            align-items: center;
            gap: 10px;
            padding: 14px 12px 14px 16px;
            border-bottom: 1px solid var(--border);
        }
        .avatar {
            display: grid;
            place-items: center;
            width: 32px;
            height: 32px;
            flex-shrink: 0;
            overflow: hidden;
            border-radius: 50%;
            background: var(--accent);
            color: var(--on-accent);
        }
        .avatar .icon { width: 16px; height: 16px; }
        .avatar img { width: 100%; height: 100%; object-fit: cover; }
        .titles { flex: 1; min-width: 0; }
        .title { margin: 0; overflow: hidden; font-size: 14px; font-weight: 600; letter-spacing: -0.01em; text-overflow: ellipsis; white-space: nowrap; }
        .subtitle { margin: 0; overflow: hidden; color: var(--muted); font-size: 12px; line-height: 1.4; text-overflow: ellipsis; white-space: nowrap; }
        .icon-button {
            display: grid;
            place-items: center;
            width: 32px;
            height: 32px;
            border: 0;
            border-radius: 8px;
            background: transparent;
            color: var(--muted);
            transition: background 0.15s, color 0.15s;
        }
        .icon-button:hover { background: var(--subtle); color: var(--fg); }
        .icon-button[hidden] { display: none; }
        :host([inline]) .close { display: none; }

        /* ---- Conversation ----------------------------------------------------------------------------------------- */
        .log { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; }
        .messages { display: flex; flex-direction: column; gap: 20px; min-height: 100%; padding: 20px 16px; }
        .user {
            align-self: flex-end;
            max-width: 82%;
            padding: 8px 14px;
            border-radius: 18px;
            background: var(--subtle);
            white-space: pre-wrap;
            overflow-wrap: anywhere;
        }
        .assistant { overflow-wrap: anywhere; animation: rise 0.25s ease-out both; }
        .note { margin-top: 6px; color: var(--muted); font-size: 12.5px; }
        .note.error { color: var(--danger); }
        .link-button { margin-left: 6px; padding: 0; border: 0; background: none; color: var(--fg); font-weight: 500; text-decoration: underline; text-underline-offset: 2px; }

        /* Three dots while the answer is on its way. */
        .typing { display: flex; gap: 4px; padding: 8px 0; }
        .typing span { width: 6px; height: 6px; border-radius: 50%; background: var(--muted); animation: blink 1.2s infinite ease-in-out; }
        .typing span:nth-child(2) { animation-delay: 0.15s; }
        .typing span:nth-child(3) { animation-delay: 0.3s; }

        /* The welcome screen, before the first message. */
        .welcome { display: flex; flex-direction: column; align-items: center; margin: auto 0; padding: 8px 4px; text-align: center; }
        .welcome .avatar { width: 44px; height: 44px; }
        .welcome .avatar .icon { width: 20px; height: 20px; }
        .welcome h3 { margin: 14px 0 0; font-size: 17px; font-weight: 600; letter-spacing: -0.015em; }
        .welcome p { margin: 4px 0 0; color: var(--muted); font-size: 13.5px; }
        .suggestions { display: grid; gap: 8px; width: 100%; margin-top: 22px; }
        .suggestion {
            display: flex;
            align-items: center;
            gap: 10px;
            padding: 10px 12px;
            border: 1px solid var(--border);
            border-radius: 12px;
            background: var(--bg);
            font-size: 13.5px;
            text-align: left;
            transition: background 0.15s, border-color 0.15s;
        }
        .suggestion span { flex: 1; }
        .suggestion .icon { width: 15px; height: 15px; color: var(--muted); transition: transform 0.15s; }
        .suggestion:hover { background: var(--subtle); }
        .suggestion:hover .icon { transform: translateX(2px); }

        /* ---- Answer text (Markdown) ------------------------------------------------------------------------------- */
        .markdown > :first-child { margin-top: 0; }
        .markdown > :last-child { margin-bottom: 0; }
        .markdown :is(p, ul, ol, pre, blockquote, .table) { margin: 0 0 10px; }
        .markdown :is(h1, h2, h3, h4, h5, h6) { margin: 16px 0 6px; font-size: 14px; font-weight: 600; }
        .markdown :is(ul, ol) { padding-left: 20px; }
        .markdown li { margin: 2px 0; }
        .markdown a { color: inherit; text-decoration: underline; text-decoration-color: var(--muted); text-underline-offset: 2px; }
        .markdown code { padding: 1px 5px; border-radius: 5px; background: var(--subtle); font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace; font-size: 12.5px; }
        .markdown pre { overflow-x: auto; padding: 12px 14px; border: 1px solid var(--border); border-radius: 10px; background: var(--subtle); }
        .markdown pre code { padding: 0; background: none; }
        .markdown blockquote { padding-left: 12px; border-left: 2px solid var(--border); color: var(--muted); }
        .markdown hr { border: 0; border-top: 1px solid var(--border); }
        .markdown .table { overflow-x: auto; }
        .markdown table { border-collapse: collapse; font-size: 13px; }
        .markdown :is(th, td) { padding: 6px 10px; border: 1px solid var(--border); text-align: left; }
        .markdown th { background: var(--subtle); font-weight: 600; }

        /* ---- Message box ------------------------------------------------------------------------------------------ */
        .composer { padding: 0 12px 12px; }
        .input {
            display: flex;
            align-items: flex-end;
            gap: 8px;
            padding: 6px 6px 6px 14px;
            border: 1px solid var(--border);
            border-radius: 16px;
            background: var(--bg);
            box-shadow: 0 1px 2px rgb(0 0 0 / 0.04);
            transition: border-color 0.15s, box-shadow 0.15s;
        }
        .input:focus-within { border-color: color-mix(in srgb, var(--fg) 30%, var(--border)); box-shadow: 0 0 0 3px color-mix(in srgb, var(--fg) 6%, transparent); }
        textarea {
            flex: 1;
            max-height: 140px;
            min-height: 24px;
            margin: 5px 0;
            padding: 0;
            border: 0;
            outline: none;
            background: transparent;
            line-height: 1.5;
            resize: none;
        }
        textarea:focus-visible { outline: none; } /* the box around it shows focus instead */
        textarea::placeholder { color: var(--muted); }
        .send {
            display: grid;
            place-items: center;
            width: 32px;
            height: 32px;
            flex-shrink: 0;
            border: 0;
            border-radius: 50%;
            background: var(--accent);
            color: var(--on-accent);
            transition: opacity 0.15s, background 0.15s;
        }
        .send .icon { width: 16px; height: 16px; stroke-width: 2.4; }
        .send:disabled { background: var(--subtle); color: var(--muted); cursor: default; }
        .send.stop .icon { fill: currentColor; width: 12px; height: 12px; }
        .footer { margin: 8px 4px 0; color: var(--muted); font-size: 11.5px; text-align: center; }
        .footer:empty { display: none; }

        :focus-visible { outline: 2px solid color-mix(in srgb, var(--fg) 45%, transparent); outline-offset: 2px; }
        .launcher:focus-visible { outline-offset: 3px; }

        @keyframes rise { from { opacity: 0; transform: translateY(4px); } }
        @keyframes blink { 0%, 80%, 100% { opacity: 0.25; } 40% { opacity: 1; } }

        /* People who ask their system for less motion get none. */
        @media (prefers-reduced-motion: reduce) {
            *, *::before, *::after { animation: none !important; transition: none !important; }
        }
    `

    // ========================================================================================================= 2. Icons

    const ICONS = {
        chat: "M7.9 20A9 9 0 1 0 4 16.1L2 22Z",
        close: "M18 6 6 18M6 6l12 12",
        down: "m6 9 6 6 6-6",
        send: "M12 19V5M5 12l7-7 7 7",
        stop: "M6 6h12v12H6z",
        reset: "M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8M3 3v5h5",
        arrow: "M5 12h14M12 5l7 7-7 7",
        spark: "M12 3l1.8 5.4L19 10l-5.2 1.6L12 17l-1.8-5.4L5 10l5.2-1.6z"
    }

    /** An SVG icon element, by name. */
    function icon(name, className = "") {
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg")
        svg.setAttribute("viewBox", "0 0 24 24")
        svg.setAttribute("aria-hidden", "true")
        svg.setAttribute("class", `icon ${className}`.trim())
        const path = document.createElementNS("http://www.w3.org/2000/svg", "path")
        path.setAttribute("d", ICONS[name])
        svg.append(path)
        return svg
    }

    /**
     * Creates an element: h("p", { class: "note" }, "Hello"). Children that are strings become text, never HTML, so
     * nothing passed in here can inject markup into the page.
     */
    function h(tag, attributes = {}, ...children) {
        const element = document.createElement(tag)
        for (const [name, value] of Object.entries(attributes)) {
            if (value === undefined || value === null || value === false) continue
            if (typeof value === "function") element.addEventListener(name.slice(2), value)
            else element.setAttribute(name, value === true ? "" : value)
        }
        element.append(...children.filter((child) => child !== null && child !== undefined && child !== false))
        return element
    }

    // ====================================================================================================== 3. Markdown
    // Models answer in Markdown. Answers are untrusted text (a model can repeat anything it has read), so they are never
    // put into the page as HTML. Instead the text is parsed into a small tree of plain objects, and page elements are
    // built from that tree one by one. An answer containing <script> just shows those characters.

    const INLINE = [
        { re: /^`([^`]+)`/, make: (m) => node("code", [text(m[1])]) },
        { re: /^\[([^\]]+)\]\(([^)\s]+)\)/, make: (m) => ({ type: "link", href: m[2], children: parseInline(m[1]) }) },
        { re: /^(\*\*|__)(?=\S)([\s\S]*?\S)\1/, make: (m) => node("strong", parseInline(m[2])) },
        { re: /^~~(?=\S)([\s\S]*?\S)~~/, make: (m) => node("del", parseInline(m[1])) },
        { re: /^(\*|_)(?=\S)([\s\S]*?\S)\1(?![\w*])/, make: (m) => node("em", parseInline(m[2])) }
    ]
    const node = (tag, children = []) => ({ type: "element", tag, children })
    const text = (value) => ({ type: "text", value })

    /** Bold, italic, code, strikethrough and links inside one paragraph. */
    function parseInline(source) {
        const out = []
        let plain = ""
        let i = 0
        while (i < source.length) {
            const rest = source.slice(i)
            if (rest[0] === "\\" && /^[\\`*_~[\]()#>-]/.test(rest.slice(1))) {
                plain += rest[1] // a backslash makes the next character literal: \* is a star
                i += 2
                continue
            }
            const midWord = rest[0] === "_" && /\w/.test(source[i - 1] ?? "") // snake_case is not emphasis
            const found = midWord ? null : INLINE.map((rule) => ({ rule, m: rule.re.exec(rest) })).find((x) => x.m)
            if (found) {
                if (plain) out.push(text(plain))
                plain = ""
                out.push(found.rule.make(found.m))
                i += found.m[0].length
            } else {
                plain += rest[0]
                i += 1
            }
        }
        if (plain) out.push(text(plain))
        return out
    }

    const FENCE = /^ {0,3}(`{3,}|~{3,})/
    const HEADING = /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/
    const RULE = /^ {0,3}([-*_])(\s*\1){2,}\s*$/
    const QUOTE = /^ {0,3}>\s?/
    const ITEM = /^( *)([-*+]|\d{1,9}[.)])\s+(.*)$/
    const TABLE_LINE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/
    const cells = (line) => line.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim())
    const startsBlock = (line) => FENCE.test(line) || HEADING.test(line) || RULE.test(line) || QUOTE.test(line) || ITEM.test(line)

    /** Paragraphs, headings, lists, quotes, code blocks, tables and rules. */
    function parseBlocks(lines) {
        const blocks = []
        let i = 0
        while (i < lines.length) {
            const line = lines[i]
            if (line.trim() === "") {
                i += 1
            } else if (FENCE.test(line)) {
                const marker = FENCE.exec(line)[1]
                const body = []
                i += 1
                while (i < lines.length && !lines[i].trim().startsWith(marker)) body.push(lines[i++])
                i += 1
                blocks.push(node("pre", [node("code", [text(body.join("\n"))])]))
            } else if (HEADING.test(line)) {
                const [, hashes, content] = HEADING.exec(line)
                blocks.push(node(`h${hashes.length}`, parseInline(content)))
                i += 1
            } else if (RULE.test(line)) {
                blocks.push(node("hr"))
                i += 1
            } else if (QUOTE.test(line)) {
                const body = []
                while (i < lines.length && QUOTE.test(lines[i])) body.push(lines[i++].replace(QUOTE, ""))
                blocks.push(node("blockquote", parseBlocks(body)))
            } else if (ITEM.test(line)) {
                const [, spaces, firstMarker] = ITEM.exec(line)
                const ordered = /\d/.test(firstMarker)
                const list = node(ordered ? "ol" : "ul")
                while (i < lines.length) {
                    const item = ITEM.exec(lines[i])
                    if (!item || item[1].length !== spaces.length || /\d/.test(item[2]) !== ordered) break
                    // An item is its first line plus the lines indented under it, which may hold a nested list.
                    const body = [item[3]]
                    i += 1
                    while (i < lines.length && (lines[i].length - lines[i].trimStart().length > spaces.length || (lines[i].trim() === "" && /^\s+\S/.test(lines[i + 1] ?? "")))) {
                        body.push(lines[i].slice(Math.min(spaces.length + 2, lines[i].length - lines[i].trimStart().length)))
                        i += 1
                    }
                    const inner = parseBlocks(body)
                    list.children.push(node("li", inner[0]?.tag === "p" ? [...inner[0].children, ...inner.slice(1)] : inner))
                }
                blocks.push(list)
            } else if (line.includes("|") && TABLE_LINE.test(lines[i + 1] ?? "")) {
                const row = (source, tag) => node("tr", cells(source).map((cell) => node(tag, parseInline(cell))))
                const body = node("tbody")
                i += 2
                while (i < lines.length && lines[i].includes("|")) body.children.push(row(lines[i++], "td"))
                blocks.push(node("table", [node("thead", [row(line, "th")]), body]))
            } else {
                const paragraph = [line.trim()]
                i += 1
                while (i < lines.length && lines[i].trim() !== "" && !startsBlock(lines[i])) paragraph.push(lines[i++].trim())
                blocks.push(node("p", parseInline(paragraph.join("\n"))))
            }
        }
        return blocks
    }

    /** Markdown text as a tree of plain objects: { type: "element", tag, children } and { type: "text", value }. */
    function parseMarkdown(source) {
        return parseBlocks(source.replace(/\t/g, "    ").split(/\r?\n/))
    }

    /** Builds page elements from the tree. Links open only if they are http(s) or mailto, in a new tab. */
    function toElements(nodes) {
        return nodes.map((item) => {
            if (item.type === "text") {
                // A line break inside a paragraph stays a line break, as people expect in chat.
                const fragment = document.createDocumentFragment()
                item.value.split("\n").forEach((line, n) => fragment.append(...(n > 0 ? [document.createElement("br")] : []), line))
                return fragment
            }
            if (item.type === "link") {
                const safe = /^(https?:|mailto:)/i.test(item.href)
                return safe
                    ? h("a", { href: item.href, target: "_blank", rel: "noopener noreferrer" }, ...toElements(item.children))
                    : h("span", {}, ...toElements(item.children))
            }
            const element = h(item.tag, {}, ...toElements(item.children))
            return item.tag === "table" ? h("div", { class: "table" }, element) : element // wide tables scroll sideways
        })
    }

    // ==================================================================================================== 4. The server
    // The chat sends the whole conversation to the endpoint, and the server streams the answer back as Server-Sent
    // Events: one "data:" line per piece, each followed by a blank line.
    //
    //     request:   POST /api/chat   {"messages": [{"role": "user", "content": "Hi"}]}
    //     response:  data: {"text": "Hello"}
    //                data: {"text": " there!"}
    //                data: [DONE]
    //
    // A server can also send data: {"error": "message"} to report a problem. README.md has a complete server.

    /** Reads the "data:" lines of a streamed response, one at a time, as they arrive. */
    async function* readServerEvents(response) {
        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let buffered = ""
        for (;;) {
            const { done, value } = await reader.read()
            // A network chunk can end in the middle of a line, so text is kept until its line is complete.
            buffered += decoder.decode(value, { stream: !done })
            const lines = buffered.split(/\r?\n/)
            buffered = done ? "" : lines.pop()
            for (const line of lines) if (line.startsWith("data:")) yield line.slice(5).trim()
            if (done) return
        }
    }

    /**
     * Sends the conversation and calls onText with each piece of the answer. Resolves when the answer is complete;
     * throws if it failed or was cut off.
     */
    async function askServer(endpoint, messages, onText, signal) {
        const response = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
            body: JSON.stringify({ messages }),
            signal
        })
        if (!response.ok || !response.body) throw new Error(`The server answered ${response.status}.`)
        for await (const data of readServerEvents(response)) {
            if (data === "[DONE]") return
            const event = JSON.parse(data)
            if (typeof event.error === "string") throw new Error(event.error)
            if (typeof event.text === "string") onText(event.text)
        }
        // The stream ended without [DONE]: the connection dropped part way.
        throw new Error("The answer was cut off.")
    }

    /** Demo mode: a pretend answer, typed out like a real one, so the chat can be tried without a server. */
    async function askDemo(messages, onText, signal) {
        const question = messages.at(-1).content
        const answer =
            `This is **demo mode**, so this reply comes from the page itself, not from an AI.\n\n` +
            `You wrote: *${question.replace(/[*_`[\]]/g, "")}*\n\n` +
            "To connect a real model, remove the `demo` attribute and point `endpoint` at a server, such as the ones in `servers/`."
        for (const word of answer.split(/(?<= )/)) {
            if (signal.aborted) return
            await new Promise((resolve) => setTimeout(resolve, 25))
            onText(word)
        }
    }

    // =================================================================================================== 5. The element

    class AgenticChat extends HTMLElement {
        // Changing any of these attributes redraws the chat.
        static observedAttributes = ["name", "subtitle", "greeting", "intro", "suggestions", "placeholder", "footer", "accent", "theme", "avatar", "inline"]

        /** The conversation: [{ role: "user" | "assistant", content: "...", status }] */
        messages = []
        #busy = false
        #controller = null
        #ui = {}

        constructor() {
            super()
            this.attachShadow({ mode: "open" })
        }

        connectedCallback() {
            this.#build()
            this.#dark.addEventListener("change", this.#applyTheme)
            document.addEventListener("keydown", this.#onKey)
            if (this.hasAttribute("open")) this.open()
        }

        disconnectedCallback() {
            this.#dark.removeEventListener("change", this.#applyTheme)
            document.removeEventListener("keydown", this.#onKey)
            this.#controller?.abort()
        }

        attributeChangedCallback() {
            if (this.isConnected) this.#build()
        }

        // ---- Things a page can call: chat.open(), chat.close(), chat.toggle(), chat.send("Hi"), chat.reset() -------

        open() {
            this.toggleAttribute("data-open", true)
            this.#ui.launcher?.setAttribute("aria-expanded", "true")
            this.#ui.launcher?.setAttribute("aria-label", "Close chat")
            setTimeout(() => this.#ui.textarea?.focus(), 50)
        }

        close() {
            this.removeAttribute("data-open")
            this.#ui.launcher?.setAttribute("aria-expanded", "false")
            this.#ui.launcher?.setAttribute("aria-label", "Open chat")
        }

        toggle() {
            this.hasAttribute("data-open") ? this.close() : this.open()
        }

        /** Sends a message as if the person had typed it. Returns false if it could not be sent right now. */
        send(content) {
            const message = String(content ?? "").trim()
            if (!message || this.#busy) return false
            this.messages.push({ role: "user", content: message })
            this.#answer()
            return true
        }

        /** Stops the answer that is arriving. What arrived so far stays. */
        stop() {
            this.#controller?.abort()
        }

        /** Clears the conversation. */
        reset() {
            this.stop()
            this.messages = []
            this.#render()
        }

        // ---- Answering -----------------------------------------------------------------------------------------------

        async #answer() {
            // Only finished messages are sent: a failed or empty reply is not part of the conversation.
            const history = this.messages.filter((m) => m.content && (m.role === "user" || m.status === "done")).map(({ role, content }) => ({ role, content }))
            const reply = { role: "assistant", content: "", status: "streaming" }
            this.messages.push(reply)
            this.#busy = true
            this.#controller = new AbortController()
            const signal = this.#controller.signal
            this.#render()

            const onText = (piece) => {
                reply.content += piece
                this.#scheduleRender()
            }
            try {
                if (this.hasAttribute("demo")) await askDemo(history, onText, signal)
                else await askServer(this.getAttribute("endpoint") || "/api/chat", history, onText, signal)
                reply.status = signal.aborted ? "stopped" : "done"
            } catch (error) {
                reply.status = signal.aborted ? "stopped" : "error"
                reply.error = error instanceof Error ? error.message : "Something went wrong."
            }
            if (!this.messages.includes(reply)) return // the conversation was reset meanwhile
            this.#busy = false
            this.#render()
        }

        /** Asks again after a failed or stopped answer. */
        #retry() {
            if (this.#busy || this.messages.at(-1)?.role !== "assistant") return
            this.messages.pop()
            this.#answer()
        }

        // ---- Drawing -------------------------------------------------------------------------------------------------

        #dark = window.matchMedia("(prefers-color-scheme: dark)")
        #frame = 0

        /** Builds the frame of the chat once: launcher, header, conversation area and message box. */
        #build() {
            const title = this.getAttribute("name") || "Assistant"
            const avatar = () =>
                h("span", { class: "avatar", "aria-hidden": "true" }, this.getAttribute("avatar") ? h("img", { src: this.getAttribute("avatar"), alt: "" }) : icon("spark"))

            const textarea = h("textarea", { rows: "1", "aria-label": "Message", placeholder: this.getAttribute("placeholder") || "Ask a question\u2026", maxlength: "4000" })
            const send = h("button", { type: "submit", class: "send", "aria-label": "Send" }, icon("send"))
            const reset = h("button", { type: "button", class: "icon-button", title: "New chat", "aria-label": "New chat", onclick: () => this.reset() }, icon("reset"))
            const messages = h("div", { class: "messages" })
            const log = h("div", { class: "log", role: "log", "aria-label": "Conversation", "aria-live": "polite" }, messages)
            const launcher = h(
                "button",
                { type: "button", class: "launcher", "aria-label": "Open chat", "aria-expanded": "false", onclick: () => this.toggle() },
                icon("chat", "when-closed"),
                icon("down", "when-open")
            )

            textarea.addEventListener("keydown", (event) => {
                // Enter sends; Shift+Enter starts a new line; nothing happens while an input method is composing.
                if (event.key !== "Enter" || event.shiftKey || event.isComposing) return
                event.preventDefault()
                if (this.send(textarea.value)) textarea.value = ""
                this.#fitTextarea()
            })
            textarea.addEventListener("input", () => this.#fitTextarea())

            const panel = h(
                "section",
                { class: "panel", "aria-label": title },
                h(
                    "header",
                    { class: "header" },
                    avatar(),
                    h("div", { class: "titles" }, h("h2", { class: "title" }, title), this.getAttribute("subtitle") ? h("p", { class: "subtitle" }, this.getAttribute("subtitle")) : null),
                    reset,
                    h("button", { type: "button", class: "icon-button close", "aria-label": "Close chat", onclick: () => this.close() }, icon("close"))
                ),
                log,
                h(
                    "form",
                    {
                        class: "composer",
                        onsubmit: (event) => {
                            event.preventDefault()
                            if (this.#busy) this.stop()
                            else if (this.send(textarea.value)) textarea.value = ""
                            this.#fitTextarea()
                        }
                    },
                    h("div", { class: "input" }, textarea, send),
                    h("p", { class: "footer" }, this.getAttribute("footer") ?? "")
                )
            )

            this.#ui = { launcher, panel, messages, log, textarea, send, reset, avatar }
            textarea.addEventListener("input", () => this.#updateSend())
            this.shadowRoot.replaceChildren(h("style", {}, STYLES), ...(this.hasAttribute("inline") ? [] : [launcher]), panel)
            this.#applyTheme()
            this.#render()
            if (this.hasAttribute("data-open")) this.open()
        }

        /** Light or dark, and the accent colour, with text on the accent that stays readable whatever colour is chosen. */
        #applyTheme = () => {
            const theme = this.getAttribute("theme") || "light"
            this.toggleAttribute("data-dark", theme === "dark" || (theme === "auto" && this.#dark.matches))
            const accent = this.getAttribute("accent")
            if (accent) {
                this.style.setProperty("--accent", accent)
                this.style.setProperty("--on-accent", isLight(accent) ? "#18181b" : "#ffffff")
            } else {
                // No accent given: near-black in light mode, near-white in dark mode.
                const dark = this.hasAttribute("data-dark")
                this.style.setProperty("--accent", dark ? "#fafafa" : "#18181b")
                this.style.setProperty("--on-accent", dark ? "#18181b" : "#ffffff")
            }
        }

        #onKey = (event) => {
            if (event.key === "Escape" && this.hasAttribute("data-open") && !this.hasAttribute("inline")) {
                this.close()
                this.#ui.launcher?.focus()
            }
        }

        #fitTextarea() {
            const { textarea } = this.#ui
            textarea.style.height = "auto"
            textarea.style.height = `${textarea.scrollHeight}px`
            this.#updateSend()
        }

        #updateSend() {
            const { send, textarea } = this.#ui
            send.replaceChildren(icon(this.#busy ? "stop" : "send"))
            send.classList.toggle("stop", this.#busy)
            send.setAttribute("aria-label", this.#busy ? "Stop" : "Send")
            send.disabled = !this.#busy && textarea.value.trim() === ""
        }

        /** Many small pieces arrive per second; drawing at most once per screen refresh keeps scrolling smooth. */
        #scheduleRender() {
            if (!this.#frame) this.#frame = requestAnimationFrame(() => this.#render())
        }

        /** Draws the conversation from this.messages. */
        #render() {
            cancelAnimationFrame(this.#frame)
            this.#frame = 0
            const { messages, log, reset, avatar } = this.#ui
            if (!messages) return
            // Keep following the answer only if the person is already at the bottom; never pull them away from reading.
            const following = log.scrollHeight - log.scrollTop - log.clientHeight < 60

            if (this.messages.length === 0) {
                const suggestions = (this.getAttribute("suggestions") || "").split("|").map((s) => s.trim()).filter(Boolean)
                messages.replaceChildren(
                    h(
                        "div",
                        { class: "welcome" },
                        avatar(),
                        h("h3", {}, this.getAttribute("greeting") || "How can I help?"),
                        this.getAttribute("intro") ? h("p", {}, this.getAttribute("intro")) : null,
                        suggestions.length
                            ? h("div", { class: "suggestions" }, ...suggestions.map((s) => h("button", { type: "button", class: "suggestion", onclick: () => this.send(s) }, h("span", {}, s), icon("arrow"))))
                            : null
                    )
                )
            } else {
                messages.replaceChildren(...this.messages.map((message, index) => this.#message(message, index === this.messages.length - 1)))
            }
            reset.hidden = this.messages.length === 0
            this.#updateSend()
            if (following) log.scrollTop = log.scrollHeight
        }

        #message(message, last) {
            if (message.role === "user") return h("div", { class: "user" }, message.content)
            const body = h("div", { class: "assistant" })
            if (message.content) body.append(h("div", { class: "markdown" }, ...toElements(parseMarkdown(message.content))))
            else if (message.status === "streaming") body.append(h("div", { class: "typing", role: "status", "aria-label": "Writing" }, h("span"), h("span"), h("span")))
            const retry = last && !this.#busy ? h("button", { type: "button", class: "link-button", onclick: () => this.#retry() }, "Try again") : null
            if (message.status === "error") body.append(h("p", { class: "note error", role: "alert" }, message.error || "Something went wrong.", retry))
            if (message.status === "stopped") body.append(h("p", { class: "note" }, "Stopped.", retry))
            return body
        }
    }

    /** True for a light colour, which needs dark text on it. Works for any CSS colour, by drawing one pixel of it. */
    function isLight(color) {
        const context = document.createElement("canvas").getContext("2d")
        if (!context) return false
        context.fillStyle = color
        context.fillRect(0, 0, 1, 1)
        const [r, g, b] = context.getImageData(0, 0, 1, 1).data
        return 0.2126 * r + 0.7152 * g + 0.0722 * b > 165 // perceived brightness, 0 to 255
    }

    // Also usable on their own, and by the tests.
    AgenticChat.parseMarkdown = parseMarkdown
    AgenticChat.readServerEvents = readServerEvents

    if (!customElements.get("agentic-chat")) customElements.define("agentic-chat", AgenticChat)
})()
