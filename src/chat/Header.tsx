import type { JSX } from "react"
import { HeartPulse, RotateCcw, X } from "lucide-react"
import { Button } from "../components/ui/button.tsx"
import type { ChatConfig } from "./types.ts"

/** The provider's mark: their logo, or a neutral care glyph when they gave none. */
export function ProviderMark({ provider, className }: { provider: ChatConfig["provider"]; className: string }): JSX.Element {
    return (
        <span aria-hidden className={`flex shrink-0 items-center justify-center overflow-hidden ${className}`}>
            {provider.logoUrl === undefined ? (
                <HeartPulse className="size-[55%]" strokeWidth={2.2} />
            ) : (
                <img src={provider.logoUrl} alt="" className="size-full object-cover" />
            )}
        </span>
    )
}

type HeaderProps = {
    provider: ChatConfig["provider"]
    /** Shown only once there is a conversation to clear. */
    onReset: (() => void) | undefined
    onClose: (() => void) | undefined
}

const onSheen = "text-white hover:bg-white/15 hover:text-white dark:hover:bg-white/15"

export function Header({ provider, onReset, onClose }: HeaderProps): JSX.Element {
    return (
        <header className="cc-sheen relative flex shrink-0 items-center gap-3 px-4 py-3.5 text-white">
            <ProviderMark provider={provider} className="size-10 rounded-xl bg-white/18 ring-1 ring-white/30 backdrop-blur" />
            <div className="min-w-0 flex-1">
                <h1 className="truncate text-[0.95rem] leading-tight font-semibold tracking-tight">{provider.name}</h1>
                {provider.tagline !== undefined && (
                    <p className="flex items-center gap-1.5 truncate text-xs text-white/85">
                        <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-emerald-300 shadow-[0_0_0_3px_rgb(110_231_183/0.25)]" />
                        <span className="truncate">{provider.tagline}</span>
                    </p>
                )}
            </div>
            {onReset && (
                <Button variant="ghost" size="sm" className={onSheen} onClick={onReset}>
                    <RotateCcw data-icon="inline-start" />
                    New chat
                </Button>
            )}
            {onClose && (
                <Button variant="ghost" size="icon" className={onSheen} aria-label="Close chat" onClick={onClose}>
                    <X />
                </Button>
            )}
        </header>
    )
}
