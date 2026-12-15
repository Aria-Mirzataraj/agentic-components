// The theme's scope. Every colour token is set on this element, so the kit themes itself and nothing around it.
import { useSyncExternalStore } from "react"
import type { CSSProperties, ComponentProps, JSX } from "react"
import { cn } from "cn"
import type { ChatConfig } from "./types.ts"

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
    const accent = theme?.accent === undefined ? {} : ({ "--cc-accent": theme.accent } as CSSProperties)
    return <div className={cn("care-chat", dark && "dark", className)} style={{ ...accent, ...style }} {...props} />
}
