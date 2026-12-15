// The whole chat: a config and a transport in, a complete conversation interface out. It fills whatever box it is
// given, so the same component is a full page, a card, or the panel of the floating launcher.
import type { JSX } from "react"
import { cn } from "cn"
import { pendingApprovals } from "../../core/conversation.js"
import type { Guard } from "../../core/chat.js"
import type { ChatConfig, Transport } from "../../core/protocol.js"
import { Composer } from "./Composer.tsx"
import { Header } from "./Header.tsx"
import type { PartRenderers } from "./parts.tsx"
import { Themed } from "./Themed.tsx"
import { Thread } from "./Thread.tsx"
import { useChat } from "./useChat.ts"

export type AgenticChatProps = {
    config: ChatConfig
    transport: Transport
    /** Checks run in the page on what the person types, before the server answers. */
    guards?: Guard[] | undefined
    /** Replacement components for any part type. */
    renderers?: PartRenderers | undefined
    /** Adds a close button to the header. */
    onClose?: (() => void) | undefined
    className?: string | undefined
}

const levelColour = {
    info: "[--level:var(--ac-info)] [--level-soft:var(--ac-info-soft)]",
    warning: "[--level:var(--ac-warning)] [--level-soft:var(--ac-warning-soft)]",
    urgent: "[--level:var(--ac-urgent)] [--level-soft:var(--ac-urgent-soft)]"
} as const

export function AgenticChat({ config, transport, guards, renderers = {}, onClose, className }: AgenticChatProps): JSX.Element {
    const chat = useChat(transport, guards)
    return (
        <Themed theme={config.theme} className={cn("flex size-full min-h-0 flex-col overflow-hidden", className)}>
            <Header config={config} onReset={chat.messages.length > 0 ? chat.reset : undefined} onClose={onClose} />
            {config.banner !== undefined && (
                <p
                    role="note"
                    className={cn(
                        "shrink-0 border-b border-(--level)/20 bg-(--level-soft) px-4 py-2 text-center text-xs font-medium text-(--level)",
                        levelColour[config.banner.level ?? "info"]
                    )}
                >
                    {config.banner.text}
                </p>
            )}
            <Thread chat={chat} config={config} renderers={renderers} />
            <Composer
                composer={config.composer}
                busy={chat.busy}
                waiting={pendingApprovals(chat.messages).length > 0}
                onSend={chat.send}
                onStop={chat.stop}
            />
            {config.footer !== undefined && (
                <p className="text-muted-foreground shrink-0 border-t px-4 py-2 text-center text-[0.7rem] leading-snug">{config.footer}</p>
            )}
        </Themed>
    )
}
