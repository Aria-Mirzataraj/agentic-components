import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

// A relative base, so the built page works from any folder or behind any path.
export default defineConfig({ base: "./", plugins: [react(), tailwindcss()] })
