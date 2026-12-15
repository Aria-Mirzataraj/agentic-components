// The kit's whole contract: what a provider configures, and what a backend must speak. The interface knows nothing
// about any vendor. Anything that can answer a message with a stream of events can sit behind it.

/** Where an answer came from: a document the provider has published, never the open web. */
export type Source = {
    title: string
    /** A section, page or version, shown after the title. */
    detail?: string
}

/** What a backend sends back while it answers, in any order and any number. */
export type ChatEvent =
    /** The next piece of the answer's text (Markdown). */
    | { type: "text"; delta: string }
    /** The provider documents the answer draws on. */
    | { type: "sources"; sources: Source[] }
    /** The question needs urgent attention: show the provider's urgent-care signpost. */
    | { type: "urgent" }
    /** Follow-up questions to offer under the answer. */
    | { type: "suggestions"; items: string[] }

export type ChatMessage = {
    id: string
    role: "user" | "assistant"
    text: string
    /** `streaming` while the answer arrives; `stopped` when the person cut it short; `error` when the backend failed. */
    status: "streaming" | "done" | "stopped" | "error"
    urgent: boolean
    sources: Source[]
    suggestions: string[]
}

export type ChatRequest = {
    message: string
    /** The conversation before this message, oldest first. */
    history: readonly ChatMessage[]
    /** Aborted when the person stops the answer or starts a new conversation. */
    signal: AbortSignal
}

/** The one thing a backend implements. Throwing (or rejecting) shows the error state with a retry. */
export type ChatTransport = {
    send: (request: ChatRequest) => AsyncIterable<ChatEvent>
}

export type UrgentContact = {
    label: string
    /** The number or address as people read it. */
    detail: string
    /** A `tel:`, `https:` or `mailto:` address, to make the contact one tap. */
    href?: string
}

export type ChatConfig = {
    provider: {
        name: string
        /** One line under the name, such as "Out-of-hours aftercare guidance". */
        tagline?: string
        logoUrl?: string
    }
    theme?: {
        /** Any CSS colour. It is darkened as needed so white text on it stays readable. */
        accent?: string
        scheme?: "light" | "dark" | "auto"
    }
    welcome: {
        title: string
        body: string
        suggestions?: string[]
    }
    /** Always on screen, above the conversation. */
    emergency: { text: string }
    /** The signpost shown when a question needs urgent attention. */
    urgent: {
        title: string
        body: string
        contacts: UrgentContact[]
    }
    /**
     * Words and phrases that show the urgent signpost at once, before the backend answers. A safety net under the
     * backend's own judgement, not a replacement for it.
     */
    redFlags?: string[]
    composer?: {
        placeholder?: string
        /** Shown under the input. Defaults to a reminder not to enter identifying details. */
        hint?: string
        maxLength?: number
    }
    /** Small print under the composer. */
    disclaimer?: string
    /** Hosts whose `https` links in answers may be opened (in a new tab). Every other link is shown as text. */
    linkHosts?: string[]
}
