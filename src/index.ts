// Care Chat: everything a host imports.
export { CareChat } from "./chat/CareChat.tsx"
export type { CareChatProps } from "./chat/CareChat.tsx"
export { Launcher } from "./chat/Launcher.tsx"
export type { LauncherProps } from "./chat/Launcher.tsx"
export { useChat } from "./chat/useChat.ts"
export type { Chat } from "./chat/useChat.ts"
export { matchesRedFlag } from "./chat/state.ts"
export type {
    ChatConfig,
    ChatEvent,
    ChatMessage,
    ChatRequest,
    ChatTransport,
    Source,
    UrgentContact
} from "./chat/types.ts"
export { scriptedTransport } from "./transports/scripted.ts"
export type { Script, ScriptedReply, ScriptedRule } from "./transports/scripted.ts"
