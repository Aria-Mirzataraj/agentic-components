import { existsSync, readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { copy, runtimeFiles, source } from "./sync-wordpress.js"

describe("the WordPress plugin's copy of the web component", () => {
    for (const file of runtimeFiles())
        it(`${file} matches client/ (run pnpm sync:wordpress if not)`, () => {
            expect(existsSync(copy(file))).toBe(true)
            expect(readFileSync(copy(file), "utf8")).toBe(readFileSync(source(file), "utf8"))
        })
})
