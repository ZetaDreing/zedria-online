// Zedria Online: la página del juego. Sale a dist/ y se publica tal cual
// (GitHub Pages u otro hosting estático).
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  base: "./",
  publicDir: "public",
  plugins: [react()],
  build: {
    outDir: resolve(__dirname, "dist"),
    emptyOutDir: true,
    assetsInlineLimit: 0,
  },
  resolve: {
    alias: { "@": resolve(__dirname, "src") },
  },
});
