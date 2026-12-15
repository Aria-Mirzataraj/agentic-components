# React components

The same chat as the web component, built from React, [Tailwind CSS](https://tailwindcss.com) and [shadcn/ui](https://ui.shadcn.com) components on Base UI. Use these in a React app that already uses Tailwind; anywhere else, the [web component](../web-component/README.md) is simpler.

```tsx
import { AgenticChat, httpTransport } from "./agentic/react/index.ts"
import "./agentic/react/styles.css"

const transport = httpTransport({ url: "/chat" })

export function Support() {
    return (
        <div style={{ height: 640 }}>
            <AgenticChat config={{ title: "Support" }} transport={transport} />
        </div>
    )
}
```

Run `pnpm dev` and open the React demo to see it, with a floating "widget" mode as well.

## How it works

- **The core does the work.** [`useChat`](chat/useChat.ts) creates a chat from [`../core`](../core/README.md) and subscribes to it with React's `useSyncExternalStore`, the built-in way to read a store that lives outside React. The components only draw.
- **One component per part type.** [`parts.tsx`](chat/parts.tsx) maps each part type to a component, the same idea as the web component's renderers. Pass `renderers={{ notice: MyNotice }}` to replace any of them.
- **Markdown** goes through `unified` and `remark` with GitHub-flavoured Markdown ([`markdown/`](markdown/)). Raw HTML is shown as text, images are not loaded, and links open only for the hosts in `config.linkHosts`.
- **Styles** come from the shared [tokens](../tokens.css): [`styles.css`](styles.css) points shadcn's variables (`--primary`, `--border` and so on) at them, so this chat and the web component look alike and theme the same way.

## Components

| Export | What it is |
|---|---|
| `AgenticChat` | The whole chat. Fills the box it is given. Props: `config`, `transport`, `guards`, `renderers`, `onClose`, `className`. |
| `Launcher` | A floating button in the corner of a page that opens the chat in a panel. |
| `useChat` | The hook, for building your own layout. |
| `defaultRenderers` | The part components, to wrap or reuse. |

## Copy it

Copy, keeping the layout:

```
agentic/
├── tokens.css      from client/tokens.css
├── core/           from client/core/
└── react/          from client/react/ (demo/ is optional)
```

Install what it imports:

```bash
npm install react react-dom @base-ui/react @shadcn/react shadcn cn class-variance-authority lucide-react tw-animate-css @fontsource-variable/geist unified remark-parse remark-gfm remark-rehype hast-util-to-jsx-runtime
```

```bash
npm install -D tailwindcss @types/hast
```

Tailwind 4 must be set up in your build (for Vite, `@tailwindcss/vite`). `styles.css` tells Tailwind to scan the component files (`@source "./"`).

The `components/ui/` folder holds shadcn components that were added with the shadcn CLI and then edited; they are ordinary files now, yours to change.

## A note on CSS isolation

All colours are scoped to the `.agentic` element, but Tailwind's base styles (its reset) apply to the whole page. On pages whose CSS you control, that is fine. To put a chat on a page you do not control, use the web component, which draws in a shadow root.
