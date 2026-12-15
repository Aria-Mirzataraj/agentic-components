// Copies the web component and the core it imports into the WordPress plugin, keeping their folder layout, so the
// plugin folder works on its own when copied into wp-content/plugins. Run it after changing anything in client/:
//
//     pnpm sync:wordpress
//
// The copies are checked in, and scripts/sync-wordpress.test.js fails when they differ from client/, so a change can
// never reach one and not the other.
import { copyFileSync, mkdirSync, readdirSync } from "node:fs"
import { dirname } from "node:path"
import { fileURLToPath } from "node:url"

const root = new URL("../", import.meta.url)
const assets = new URL("wordpress/agentic-components/assets/", root)

/** Every file the web component needs at run time, relative to client/. Tests and the demo page are left out. */
export function runtimeFiles() {
    const from = (/** @type {string} */ folder) =>
        readdirSync(new URL(`client/${folder}/`, root))
            .filter((name) => (name.endsWith(".js") || name.endsWith(".css")) && !name.endsWith(".test.js"))
            .map((name) => `${folder}/${name}`)
    return ["tokens.css", ...from("core"), ...from("web-component")]
}

export const source = (/** @type {string} */ file) => new URL(`client/${file}`, root)
export const copy = (/** @type {string} */ file) => new URL(file, assets)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    for (const file of runtimeFiles()) {
        mkdirSync(dirname(fileURLToPath(copy(file))), { recursive: true })
        copyFileSync(source(file), copy(file))
        console.log(`wordpress/agentic-components/assets/${file}`)
    }
}
