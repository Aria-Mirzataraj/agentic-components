import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

// Vite is only how this repository is worked on: `pnpm dev` serves every demo, `pnpm build` makes a static site of
// them. Nothing in client/core or client/web-component needs it; those files run in a browser as they are.
export default defineConfig({
    base: "./",
    plugins: [react(), tailwindcss()],
    build: {
        rollupOptions: {
            input: {
                index: "index.html",
                react: "client/react/demo/index.html",
                webComponent: "client/web-component/demo.html"
            }
        }
    }
})
