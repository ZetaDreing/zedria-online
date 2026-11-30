// App de admin de Zedria Online (Tauri). Usa la lógica del mundo de ../src/hotel
// (moderación, catálogo) para que los dos lados hablen igual.
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: { port: 1430, strictPort: true, fs: { allow: [".."] } },
  build: { outDir: resolve(__dirname, "dist"), emptyOutDir: true },
  resolve: { alias: { "@": resolve(__dirname, "../src") } },
});
