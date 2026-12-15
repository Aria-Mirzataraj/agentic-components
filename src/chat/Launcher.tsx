// The chat as a floating button in the corner of someone else's page. The panel stays mounted while closed, so
// closing it does not lose the conversation; leaving the page does.
import { useEffect, useState } from "react"
import type { JSX } from "react"
import { ChevronDown, MessageCircleHeart } from "lucide-react"
import { cn } from "cn"
import { CareChat } from "./CareChat.tsx"
import type { CareChatProps } from "./CareChat.tsx"
import { Themed } from "./Themed.tsx"

export type LauncherProps = Pick<CareChatProps, "config" | "transport"> & {
    defaultOpen?: boolean
    /** The button's accessible name while closed. */
    label?: string
}

export function Launcher({ config, transport, defaultOpen = false, label = "Open chat" }: LauncherProps): JSX.Element {
    const [open, setOpen] = useState(defaultOpen)

    useEffect(() => {
        if (!open) return
        const onKey = (event: KeyboardEvent): void => {
            if (event.key === "Escape") setOpen(false)
        }
        window.addEventListener("keydown", onKey)
        return () => {
            window.removeEventListener("keydown", onKey)
        }
    }, [open])

    return (
        <Themed theme={config.theme} className="contents">
            <div
                role="dialog"
                aria-label={`${config.provider.name} chat`}
                hidden={!open}
                className="cc-rise fixed inset-0 z-50 overflow-hidden shadow-2xl sm:inset-auto sm:right-5 sm:bottom-24 sm:h-[min(42.5rem,calc(100dvh-7.5rem))] sm:w-[25rem] sm:rounded-2xl sm:border"
            >
                <CareChat
                    config={config}
                    transport={transport}
                    onClose={() => {
                        setOpen(false)
                    }}
                />
            </div>
            <button
                type="button"
                aria-expanded={open}
                aria-label={open ? "Close chat" : label}
                className={cn(
                    "cc-sheen focus-visible:ring-ring/50 fixed right-5 bottom-5 z-50 flex size-14 items-center justify-center rounded-full text-white shadow-xl shadow-(color:--cc-sheen)/30 transition-transform outline-none hover:scale-105 focus-visible:ring-4 active:scale-95",
                    open && "max-sm:hidden"
                )}
                onClick={() => {
                    setOpen(!open)
                }}
            >
                {open ? <ChevronDown className="size-6" /> : <MessageCircleHeart className="size-6" />}
            </button>
        </Themed>
    )
}
