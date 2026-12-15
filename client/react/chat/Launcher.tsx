// The chat as a floating button in the corner of an existing page. The panel stays mounted while closed, so closing it
// does not lose the conversation; leaving the page does.
import { useEffect, useState } from "react"
import type { JSX } from "react"
import { ChevronDown, MessageCircle } from "lucide-react"
import { cn } from "cn"
import { AgenticChat } from "./AgenticChat.tsx"
import type { AgenticChatProps } from "./AgenticChat.tsx"
import { Themed } from "./Themed.tsx"

export type LauncherProps = Omit<AgenticChatProps, "onClose" | "className"> & {
    defaultOpen?: boolean
    /** The button's accessible name while closed. */
    label?: string
}

export function Launcher({ defaultOpen = false, label = "Open chat", ...chat }: LauncherProps): JSX.Element {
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
        <Themed theme={chat.config.theme} className="contents">
            <div
                role="dialog"
                aria-label={`${chat.config.title ?? "Assistant"} chat`}
                hidden={!open}
                className="ac-rise fixed inset-0 z-50 overflow-hidden shadow-2xl sm:inset-auto sm:right-5 sm:bottom-24 sm:h-[min(42.5rem,calc(100dvh-7.5rem))] sm:w-[25rem] sm:rounded-2xl sm:border"
            >
                <AgenticChat
                    {...chat}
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
                    "focus-visible:ring-ring/50 fixed right-5 bottom-5 z-50 flex size-14 items-center justify-center rounded-full bg-(--ac-accent-strong) text-(--ac-on-accent) shadow-xl transition-transform outline-none hover:scale-105 focus-visible:ring-4 active:scale-95",
                    open && "max-sm:hidden"
                )}
                onClick={() => {
                    setOpen(!open)
                }}
            >
                {open ? <ChevronDown className="size-6" /> : <MessageCircle className="size-6" />}
            </button>
        </Themed>
    )
}
