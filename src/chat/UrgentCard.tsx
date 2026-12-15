// The urgent-care signpost. It never looks like an ordinary answer: its own colour, its own shape, and contacts that
// are one tap away. Screen readers announce it the moment it appears.
import type { JSX } from "react"
import { Phone, Siren } from "lucide-react"
import { classifyUrl } from "../markdown/url.ts"
import type { ChatConfig, UrgentContact } from "./types.ts"

const row =
    "flex items-center gap-3 rounded-lg border border-(--cc-urgent)/25 bg-card px-3 py-2.5 text-left transition-colors"

function Contact({ contact }: { contact: UrgentContact }): JSX.Element {
    const body = (
        <>
            <span
                aria-hidden
                className="flex size-8 shrink-0 items-center justify-center rounded-full bg-(--cc-urgent) text-white dark:text-black"
            >
                <Phone className="size-4" />
            </span>
            <span className="min-w-0">
                <span className="block text-sm font-semibold">{contact.label}</span>
                <span className="text-muted-foreground block text-sm tabular-nums">{contact.detail}</span>
            </span>
        </>
    )
    // Only an address that is safe to follow becomes a link.
    const safe = contact.href !== undefined && (/^tel:/i.test(contact.href) || classifyUrl(contact.href).kind === "external")
    return safe ? (
        <a
            href={contact.href}
            className={`${row} hover:bg-(--cc-urgent-soft) focus-visible:ring-3 focus-visible:ring-(--cc-urgent)/30 focus-visible:outline-none`}
        >
            {body}
        </a>
    ) : (
        <div className={row}>{body}</div>
    )
}

export function UrgentCard({ urgent }: { urgent: ChatConfig["urgent"] }): JSX.Element {
    return (
        <section
            role="alert"
            data-urgent
            className="cc-rise w-full rounded-xl border border-(--cc-urgent)/35 bg-(--cc-urgent-soft) p-3.5"
        >
            <div className="flex items-start gap-2.5">
                <Siren aria-hidden className="mt-0.5 size-5 shrink-0 text-(--cc-urgent)" />
                <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-(--cc-urgent)">{urgent.title}</h2>
                    <p className="mt-0.5 text-sm leading-relaxed">{urgent.body}</p>
                </div>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {urgent.contacts.map((contact) => (
                    <Contact key={contact.label} contact={contact} />
                ))}
            </div>
        </section>
    )
}
