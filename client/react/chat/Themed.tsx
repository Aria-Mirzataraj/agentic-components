// The theme's scope. The colour tokens (client/tokens.css) are set on this element, so the chat themes itself and
// nothing around it. The accent from the config is passed in as --ac-accent; every other colour follows from it.
import { useSyncExternalStore } from "react"
import type { CSSProperties, ComponentProps, JSX } from "react"
import { cn } from "cn"
import type { ChatConfig } from "../../core/protocol.js"

const DARK = "(prefers-color-scheme: dark)"

function subscribe(onChange: () => void): () => void {
    const query = window.matchMedia(DARK)
    query.addEventListener("change", onChange)
    return () => {
        query.removeEventListener("change", onChange)
    }
}

function useSystemDark(): boolean {
    return useSyncExternalStore(
        subscribe,
        () => window.matchMedia(DARK).matches,
        () => false
    )
}

export function Themed({ theme, className, style, ...props }: ComponentProps<"div"> & { theme: ChatConfig["theme"] }): JSX.Element {
    const systemDark = useSystemDark()
    const scheme = theme?.scheme ?? "auto"
    const dark = scheme === "dark" || (scheme === "auto" && systemDark)
    const accent = theme?.accent === undefined ? {} : ({ "--ac-accent": theme.accent } as CSSProperties)
    return <div className={cn("agentic", dark && "dark", className)} style={{ ...accent, ...style }} {...props} />
}
