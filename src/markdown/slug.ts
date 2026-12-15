// Heading ids. One deterministic mapping from heading text to an id, used by the renderer (which sets the ids) and by
// the outline (which links to them), so the two cannot disagree. Pure.

/** The base slug of a heading's text: lower case, words joined by `-`, punctuation dropped. Never empty. */
export function slugify(text: string): string {
    const slug = text
        .normalize("NFKD")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s_-]/gu, "")
        .trim()
        .replace(/[\s_]+/g, "-")
        .replace(/-{2,}/g, "-")
        .replace(/^-+|-+$/g, "")
    return slug === "" ? "section" : slug
}

/** Turns heading texts into unique ids, in the order they are given: `intro`, `intro-1`, `intro-2`. */
export type Slugger = (text: string) => string

/**
 * A fresh slugger for one document. `prefix` keeps the ids of two documents on one page apart. An id already taken,
 * even by a suffixed duplicate, is never handed out twice.
 */
export function createSlugger(prefix = ""): Slugger {
    const taken = new Set<string>()
    const counts = new Map<string, number>()
    return (text) => {
        const base = prefix + slugify(text)
        let n = counts.get(base) ?? 0
        let id = n === 0 ? base : `${base}-${n}`
        while (taken.has(id)) id = `${base}-${++n}`
        counts.set(base, n)
        taken.add(id)
        return id
    }
}
