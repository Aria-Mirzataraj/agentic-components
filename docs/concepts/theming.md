# Theming from one colour

Every chat here is themed by one value: an accent colour. Set it, and every other colour, in light and in dark, is worked out from it.

```html
<agentic-chat endpoint="/chat" style="--ac-accent: #0f766e"></agentic-chat>
```

## Tokens

All colours are **CSS custom properties**, often called design tokens, defined once in [`client/tokens.css`](../../client/tokens.css): `--ac-bg`, `--ac-surface`, `--ac-text`, `--ac-border`, `--ac-accent-strong`, and so on. The web component's stylesheet and the React components both use only these tokens, never colours written directly, so one file decides how both look.

## Relative colours

The tokens are calculated from the accent with CSS **relative colour syntax**:

```css
--ac-bg: oklch(from var(--ac-accent-base) 0.992 0.004 h);
```

`oklch(from <colour> l c h)` takes a colour apart into lightness (`l`), chroma, or colourfulness (`c`), and hue (`h`), and builds a new colour from those parts. The line above keeps the accent's hue but sets lightness to almost white and chroma to almost none, giving a background with the faintest tint of the accent. Every surface, border and text colour is made the same way, so they all belong together whatever accent is chosen.

OKLCH is used rather than RGB or HSL because its lightness matches what eyes see: two colours with the same `l` look equally light, whatever their hue. That makes rules like the next one possible.

## Keeping text readable

White text must stay readable on the accent colour, but people pick light accents too. So the accent is clamped before text goes on it:

```css
--ac-accent-strong: oklch(from var(--ac-accent-base) min(l, 0.55) c h);
```

`min(l, 0.55)` keeps the accent's own lightness when it is dark enough, and darkens it when it is not. A pale yellow accent becomes a deeper yellow behind white text. In the dark scheme the rule flips (`max(l, 0.76)`, with dark text), and the surfaces are recalculated as deep tints of the same hue.

## Dark mode

The dark palette applies when the chat's root element has the class `dark`. The `scheme` setting chooses: `light`, `dark`, or `auto`, which follows the operating system through the `prefers-color-scheme` media query and updates live when it changes.

## Scoping

The tokens are set on the `.agentic` element, not on `:root`, so they theme only the chat and never the page around it. The web component goes further and draws inside a **shadow root**, a private DOM tree that the page's CSS cannot reach, so a website's theme cannot break the chat. Custom properties are the one thing that do cross into a shadow root, which is exactly what lets the page pass `--ac-accent` in.

## Fonts

The chat uses the page's font unless told otherwise, so it looks like part of the site it is on. Set `--ac-font` to change it.
