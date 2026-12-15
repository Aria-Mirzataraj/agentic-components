// The demo: a stand-in for a provider's customer portal, with switches for the provider, the colour scheme and the
// two ways to mount the chat. It exists to show the kit and to be screenshotted; a host imports from `src/index.ts`.
import { useMemo, useState } from "react"
import type { JSX } from "react"
import { cn } from "cn"
import { CareChat, Launcher, scriptedTransport } from "../index.ts"
import type { ChatConfig } from "../index.ts"
import { Themed } from "../chat/Themed.tsx"
import { providers } from "./providers.ts"

type Scheme = NonNullable<NonNullable<ChatConfig["theme"]>["scheme"]>
type Mount = "page" | "widget"

function Segmented<T extends string>(props: { label: string; value: T; options: readonly T[]; onChange: (value: T) => void }): JSX.Element {
    return (
        <div role="group" aria-label={props.label} className="bg-card flex rounded-full border p-0.5 shadow-xs">
            {props.options.map((option) => (
                <button
                    key={option}
                    type="button"
                    aria-pressed={option === props.value}
                    className={cn(
                        "rounded-full px-3 py-1 text-xs font-medium capitalize transition-colors",
                        option === props.value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                    )}
                    onClick={() => {
                        props.onChange(option)
                    }}
                >
                    {option}
                </button>
            ))}
        </div>
    )
}

function oneOf<T extends string>(value: string | null, options: readonly T[]): T {
    return options.find((option) => option === value) ?? (options[0] as T)
}

const SCHEMES = ["light", "dark", "auto"] as const
const MOUNTS = ["page", "widget"] as const
const IDS = providers.map((provider) => provider.id)

/** A few grey bars where a real portal would have its content. */
function PortalSkeleton(): JSX.Element {
    return (
        <div aria-hidden className="mx-auto grid w-full max-w-4xl gap-4 sm:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((card) => (
                <div key={card} className="bg-card space-y-3 rounded-2xl border p-5">
                    <div className="bg-accent size-9 rounded-lg" />
                    <div className="bg-muted h-3 w-2/3 rounded-full" />
                    <div className="bg-muted h-3 rounded-full" />
                    <div className="bg-muted h-3 w-4/5 rounded-full" />
                </div>
            ))}
        </div>
    )
}

export function App(): JSX.Element {
    const params = new URLSearchParams(window.location.search)
    const [id, setId] = useState(() => oneOf(params.get("provider"), IDS))
    const [scheme, setScheme] = useState<Scheme>(() => oneOf(params.get("scheme"), SCHEMES))
    const [mount, setMount] = useState<Mount>(() => oneOf(params.get("mount"), MOUNTS))

    const provider = providers.find((candidate) => candidate.id === id) ?? (providers[0] as (typeof providers)[number])
    const config = useMemo<ChatConfig>(
        () => ({ ...provider.config, theme: { ...provider.config.theme, scheme } }),
        [provider, scheme]
    )
    const transport = useMemo(() => scriptedTransport(provider.script), [provider])

    return (
        <Themed theme={config.theme} className="relative flex min-h-dvh flex-col overflow-hidden">
            <div
                aria-hidden
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(60rem_40rem_at_10%_-10%,oklch(from_var(--cc-accent)_l_c_h/0.16),transparent_60%),radial-gradient(50rem_36rem_at_100%_110%,oklch(from_var(--cc-accent)_l_c_calc(h+50)/0.14),transparent_60%)]"
            />
            <nav className="relative flex flex-wrap items-center justify-center gap-2 px-4 py-4">
                <Segmented label="Provider" value={id} options={IDS} onChange={setId} />
                <Segmented label="Colour scheme" value={scheme} options={SCHEMES} onChange={setScheme} />
                <Segmented label="Mount" value={mount} options={MOUNTS} onChange={setMount} />
            </nav>
            <main className="relative flex min-h-0 flex-1 flex-col px-3 pb-5 sm:px-6">
                {mount === "page" ? (
                    <div className="mx-auto h-[calc(100dvh-5.5rem)] max-h-[52rem] w-full max-w-2xl overflow-hidden rounded-3xl border shadow-2xl shadow-(color:--cc-sheen)/15">
                        <CareChat key={id} config={config} transport={transport} />
                    </div>
                ) : (
                    <>
                        <PortalSkeleton />
                        <Launcher key={id} config={config} transport={transport} defaultOpen />
                    </>
                )}
            </main>
        </Themed>
    )
}
