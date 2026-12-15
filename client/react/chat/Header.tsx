import type { JSX } from "react"
import { RotateCcw, Sparkles, X } from "lucide-react"
import { Button } from "../components/ui/button.tsx"
import type { ChatConfig } from "../../core/protocol.js"

/** The chat's mark: the configured logo, or a neutral glyph when there is none. */
export function Mark({ logoUrl, className }: { logoUrl: string | undefined; className: string }): JSX.Element {
    return (
        <span aria-hidden className={`flex shrink-0 items-center justify-center overflow-hidden ${className}`}>
            {logoUrl === undefined ? <Sparkles className="size-[55%]" strokeWidth={2} /> : <img src={logoUrl} alt="" className="size-full object-cover" />}
        </span>
    )
}

type HeaderProps = {
    config: ChatConfig
    /** Shown only once there is a conversation to clear. */
    onReset: (() => void) | undefined
    onClose: (() => void) | undefined
}

const onAccent = "text-(--ac-on-accent) hover:bg-current/15 hover:text-(--ac-on-accent)"

export function Header({ config, onReset, onClose }: HeaderProps): JSX.Element {
    return (
        <header className="flex shrink-0 items-center gap-3 bg-(--ac-accent-strong) px-4 py-3.5 text-(--ac-on-accent)">
            <Mark logoUrl={config.logoUrl} className="size-10 rounded-xl bg-current/15" />
            <div className="min-w-0 flex-1">
                <h1 className="truncate text-[0.95rem] leading-tight font-semibold tracking-tight">{config.title ?? "Assistant"}</h1>
                {config.subtitle !== undefined && <p className="truncate text-xs opacity-85">{config.subtitle}</p>}
            </div>
            {onReset && (
                <Button variant="ghost" size="sm" className={onAccent} onClick={onReset}>
                    <RotateCcw data-icon="inline-start" />
                    New chat
                </Button>
            )}
            {onClose && (
                <Button variant="ghost" size="icon" className={onAccent} aria-label="Close chat" onClick={onClose}>
                    <X />
                </Button>
            )}
        </header>
    )
}
