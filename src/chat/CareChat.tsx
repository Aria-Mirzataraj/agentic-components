// The chat itself: a provider's config and a transport in, a complete conversation interface out. It fills whatever
// box it is given, so the same component is a full page, a card or the panel of the floating launcher.
import type { JSX } from "react"
import { TriangleAlert } from "lucide-react"
import { cn } from "cn"
import { Composer } from "./Composer.tsx"
import { Header } from "./Header.tsx"
import { Themed } from "./Themed.tsx"
import { Thread } from "./Thread.tsx"
import type { ChatConfig, ChatTransport } from "./types.ts"
import { useChat } from "./useChat.ts"

export type CareChatProps = {
    config: ChatConfig
    transport: ChatTransport
    /** Adds a close button to the header. */
    onClose?: (() => void) | undefined
    className?: string | undefined
}

export function CareChat({ config, transport, onClose, className }: CareChatProps): JSX.Element {
    const chat = useChat(transport, config.redFlags)
    return (
        <Themed theme={config.theme} className={cn("flex size-full min-h-0 flex-col overflow-hidden", className)}>
            <Header provider={config.provider} onReset={chat.messages.length > 0 ? chat.reset : undefined} onClose={onClose} />
            <p
                role="note"
                className="flex shrink-0 items-center justify-center gap-2 border-b border-(--cc-urgent)/20 bg-(--cc-urgent-soft) px-4 py-2 text-center text-xs font-medium text-(--cc-urgent)"
            >
                <TriangleAlert aria-hidden className="size-3.5 shrink-0" />
                {config.emergency.text}
            </p>
            <Thread config={config} messages={chat.messages} busy={chat.busy} onPick={chat.send} onRetry={chat.retry} />
            <Composer composer={config.composer} busy={chat.busy} onSend={chat.send} onStop={chat.stop} />
            {config.disclaimer !== undefined && (
                <p className="text-muted-foreground shrink-0 border-t px-4 py-2 text-center text-[0.7rem] leading-snug">
                    {config.disclaimer}
                </p>
            )}
        </Themed>
    )
}
