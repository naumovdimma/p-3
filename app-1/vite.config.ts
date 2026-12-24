import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { tanstackRouter } from "@tanstack/router-plugin/vite";

const backendTarget = process.env.BACKEND_PROXY_URL || process.env.BACKEND_DEVELOPMENT_URL || "http://127.0.0.1:8000";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  // Expose the runtime-managed backend URL to browser code as well as to the
  // dev proxy. Relative /api URLs are fine for API calls, but a download
  // anchor bypasses Vite's proxy and would otherwise resolve /uploads on the
  // frontend SPA (which returns index.html).
  define: {
    'import.meta.env.VITE_BACKEND_URL': JSON.stringify(process.env.BACKEND_DEVELOPMENT_URL || ''),
  },
  server: {
    allowedHosts: true,
    host: "::",
    port: Number(process.env.PORT) || 5173,
    proxy: {
      "/api": {
        // Frontend and backend run as independent Amazi applications in dev.
        // The runtime-provided URL keeps this proxy connected without
        // hard-coding a generated preview hostname.
        // BACKEND_PROXY_URL is dev-only: BACKEND_DEVELOPMENT_URL also feeds
        // absolute download links in production builds, so it must keep
        // pointing at the production backend there.
        target: backendTarget,
        changeOrigin: true,
      },
      "/uploads/": { target: backendTarget, changeOrigin: true },
    },
    hmr: {
      overlay: false,
    },
  },
  plugins: [
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    react(),
    mode === "development" && componentTagger(),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
