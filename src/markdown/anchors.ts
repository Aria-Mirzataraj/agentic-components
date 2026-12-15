// Following an in-document anchor. A window's own address is its router (the workbench reads `location.hash`), so an
// anchor never changes it: the heading is scrolled into view and the click ends there.
import type { MouseEvent } from "react"

/** Scrolls the element with this id into view. False when the document has none. */
export function scrollToHeading(id: string): boolean {
    const target = document.getElementById(id)
    if (target === null) return false
    target.scrollIntoView({ block: "start" })
    return true
}

/** The click handler of an anchor link: scroll, and keep the address as it is. */
export function followAnchor(event: MouseEvent, id: string): void {
    event.preventDefault()
    scrollToHeading(id)
}
