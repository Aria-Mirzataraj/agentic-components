// Drawing a parsed tree as React elements. hast-util-to-jsx-runtime is typed against the global `JSX` namespace that
// React 19 no longer declares, so its own types resolve to errors here; this file is where that is contained: what goes
// in and out is typed by us.
import type { Element, Root } from "hast"
import type { ComponentType, ReactNode } from "react"
import type { JSX } from "react"
import { Fragment, jsx, jsxs } from "react/jsx-runtime"
import { toJsxRuntime } from "hast-util-to-jsx-runtime"

/** What a component for a tag receives: the tag's own props, and the syntax node it was made from. */
export type ElementProps<T extends keyof JSX.IntrinsicElements> = JSX.IntrinsicElements[T] & { node?: Element }

/** A component, or a tag name, for each HTML tag. */
export type Components = { [T in keyof JSX.IntrinsicElements]?: ComponentType<ElementProps<T>> | T }

export function renderTree(tree: Root, components: Components): ReactNode {
    const out: unknown = toJsxRuntime(tree, {
        Fragment,
        jsx,
        jsxs,
        passNode: true,
        elementAttributeNameCase: "react",
        stylePropertyNameCase: "dom",
        components
    })
    return out as ReactNode
}
