// The core chat, as a React hook. The conversation logic lives in client/core and knows nothing about React; this hook
// only creates one chat per component and re-renders when it changes. useSyncExternalStore is React's built-in way to
// read a store that lives outside React, which is exactly what the core's `subscribe` and `getState` are for.
import { useEffect, useState, useSyncExternalStore } from "react"
import { createChat } from "../../core/chat.js"
import type { Chat, ChatState, Guard } from "../../core/chat.js"
import type { Transport } from "../../core/protocol.js"

export type UseChat = Chat & ChatState

export function useChat(transport: Transport, guards: Guard[] = []): UseChat {
    // One chat for the component's lifetime. A new transport means a new conversation, so the key changes with it.
    const [chat, setChat] = useState(() => ({ transport, chat: createChat({ transport, guards }) }))
    if (chat.transport !== transport) setChat({ transport, chat: createChat({ transport, guards }) })

    const state = useSyncExternalStore(chat.chat.subscribe, chat.chat.getState, chat.chat.getState)
    // Stop a running answer when the component goes away.
    useEffect(() => () => chat.chat.stop(), [chat])
    return { ...chat.chat, ...state }
}
