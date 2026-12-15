// The message input. Enter sends, Shift+Enter breaks the line, and the text clears only when the message was accepted.
import { useState } from "react"
import type { JSX, KeyboardEvent } from "react"
import { ArrowUp, Square } from "lucide-react"
import { cn } from "cn"
import { Button } from "../components/ui/button.tsx"
import type { ChatConfig } from "../../core/protocol.js"

const DEFAULT_MAX = 4000

type ComposerProps = {
    composer: ChatConfig["composer"]
    busy: boolean
    /** While a tool call waits for approval, the conversation cannot move on. */
    waiting: boolean
    onSend: (text: string) => boolean
    onStop: () => void
}

export function Composer({ composer, busy, waiting, onSend, onStop }: ComposerProps): JSX.Element {
    const [text, setText] = useState("")
    const max = composer?.maxLength ?? DEFAULT_MAX
    const left = max - text.length
    const ready = text.trim() !== "" && !busy && !waiting
    const hint = waiting ? "Allow or decline the request above to continue." : composer?.hint

    const submit = (): void => {
        if (onSend(text)) setText("")
    }
    const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
        // Nothing happens mid-composition, as when typing Japanese or Chinese with an input method.
        if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return
        event.preventDefault()
        submit()
    }

    return (
        <form
            className="shrink-0 px-3 pt-1 pb-3 sm:px-4"
            onSubmit={(event) => {
                event.preventDefault()
                submit()
            }}
        >
            <div className="bg-card focus-within:border-ring focus-within:ring-ring/30 mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border p-2 shadow-sm transition-shadow focus-within:ring-3">
                <textarea
                    value={text}
                    maxLength={max}
                    rows={1}
                    disabled={waiting}
                    aria-label="Your message"
                    placeholder={composer?.placeholder ?? "Ask anything…"}
                    className="placeholder:text-muted-foreground field-sizing-content max-h-40 min-h-8 flex-1 resize-none bg-transparent px-2 py-1 text-[0.95rem] leading-6 outline-none"
                    onChange={(event) => {
                        setText(event.target.value)
                    }}
                    onKeyDown={onKeyDown}
                />
                {busy ? (
                    <Button type="button" size="icon" variant="secondary" className="rounded-full" aria-label="Stop the answer" onClick={onStop}>
                        <Square className="size-3 fill-current" />
                    </Button>
                ) : (
                    <Button type="submit" size="icon" className="rounded-full" aria-label="Send" disabled={!ready}>
                        <ArrowUp strokeWidth={2.5} />
                    </Button>
                )}
            </div>
            {(hint !== undefined || left <= 100) && (
                <p className="text-muted-foreground mx-auto mt-2 flex max-w-3xl items-start gap-1.5 px-1 text-xs">
                    <span className="flex-1">{hint}</span>
                    {left <= 100 && (
                        <span className={cn("tabular-nums", left === 0 && "text-destructive font-medium")} aria-live="polite">
                            {left} left
                        </span>
                    )}
                </p>
            )}
        </form>
    )
}
