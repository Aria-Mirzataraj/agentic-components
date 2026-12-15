// What a link or image destination is, and whether anything may be done with it. A Markdown document is data from
// anywhere, so the renderer follows only in-document anchors; every other destination is shown, never opened. Pure.

export type LinkTarget =
    /** `#heading`: a place in the same document. */
    | { kind: "anchor"; id: string }
    /** A web or mail address. Shown, never followed. */
    | { kind: "external"; url: string }
    /** A path with no scheme, such as `../docs/a.md`. Shown, never followed. */
    | { kind: "relative"; url: string }
    /** A scheme that can run code or carry content (`javascript:`, `data:`, `file:`), or a form no browser reads safely. */
    | { kind: "unsafe"; url: string }

const SAFE_SCHEMES = new Set(["http", "https", "mailto"])

/** Browsers ignore control characters and spaces inside a scheme (`java\tscript:`), so the check ignores them too. */
function withoutControls(url: string): string {
    // eslint-disable-next-line no-control-regex
    return url.replace(/[\u0000- \u007f-\u009f]/g, "")
}

export function classifyUrl(url: string): LinkTarget {
    const bare = withoutControls(url)
    if (bare.startsWith("#")) {
        const raw = bare.slice(1)
        try {
            return { kind: "anchor", id: decodeURIComponent(raw) }
        } catch {
            return { kind: "unsafe", url }
        }
    }
    if (bare.startsWith("\\")) return { kind: "unsafe", url }
    const scheme = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(bare)?.[1]
    if (scheme !== undefined)
        return SAFE_SCHEMES.has(scheme.toLowerCase()) ? { kind: "external", url } : { kind: "unsafe", url }
    if (bare.startsWith("//")) return { kind: "external", url }
    return { kind: "relative", url }
}
