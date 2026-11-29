import { defineConfig } from "vite";

export default defineConfig({
  server: {
    port: 5173,
    proxy: { "/api": "http://localhost:8787" },
  },
  build: {
    // Emit fonts and other assets as files (no data: URLs), so the CSP can stay strict.
    assetsInlineLimit: 0,
    rollupOptions: {
      input: { main: "index.html", gallery: "gallery.html" },
    },
  },
});
