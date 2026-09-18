// vite.config.ts
import { defineConfig } from "file:///workspace/app-1/node_modules/.pnpm/vite@5.4.21_@types+node@22.20.1/node_modules/vite/dist/node/index.js";
import react from "file:///workspace/app-1/node_modules/.pnpm/@vitejs+plugin-react-swc@3.11.0_vite@5.4.21_@types+node@22.20.1_/node_modules/@vitejs/plugin-react-swc/index.js";
import path from "path";
import { componentTagger } from "file:///workspace/app-1/node_modules/.pnpm/lovable-tagger@1.3.3_vite@5.4.21_@types+node@22.20.1_/node_modules/lovable-tagger/dist/index.js";
import { tanstackRouterGenerator } from "file:///workspace/app-1/node_modules/.pnpm/@tanstack+router-plugin@1.168.35_@tanstack+react-router@1.170.32_react-dom@18.3.1_react_10b9bbf2eb5969595bad7b6c99a58b62/node_modules/@tanstack/router-plugin/dist/esm/vite.js";
var __vite_injected_original_dirname = "/workspace/app-1";
var vite_config_default = defineConfig(({ mode }) => ({
  // Expose the runtime-managed backend URL to browser code as well as to the
  // dev proxy. Relative /api URLs are fine for API calls, but a download
  // anchor bypasses Vite's proxy and would otherwise resolve /uploads on the
  // frontend SPA (which returns index.html).
  define: {
    "import.meta.env.VITE_BACKEND_URL": JSON.stringify(process.env.BACKEND_DEVELOPMENT_URL || "")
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
        target: process.env.BACKEND_DEVELOPMENT_URL || "http://127.0.0.1:8000",
        changeOrigin: true
      }
    },
    hmr: {
      overlay: false
    }
  },
  plugins: [
    tanstackRouterGenerator(),
    react(),
    mode === "development" && componentTagger()
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__vite_injected_original_dirname, "./src")
    }
  }
}));
export {
  vite_config_default as default
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsidml0ZS5jb25maWcudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImNvbnN0IF9fdml0ZV9pbmplY3RlZF9vcmlnaW5hbF9kaXJuYW1lID0gXCIvd29ya3NwYWNlL2FwcC0xXCI7Y29uc3QgX192aXRlX2luamVjdGVkX29yaWdpbmFsX2ZpbGVuYW1lID0gXCIvd29ya3NwYWNlL2FwcC0xL3ZpdGUuY29uZmlnLnRzXCI7Y29uc3QgX192aXRlX2luamVjdGVkX29yaWdpbmFsX2ltcG9ydF9tZXRhX3VybCA9IFwiZmlsZTovLy93b3Jrc3BhY2UvYXBwLTEvdml0ZS5jb25maWcudHNcIjtpbXBvcnQgeyBkZWZpbmVDb25maWcgfSBmcm9tIFwidml0ZVwiO1xuaW1wb3J0IHJlYWN0IGZyb20gXCJAdml0ZWpzL3BsdWdpbi1yZWFjdC1zd2NcIjtcbmltcG9ydCBwYXRoIGZyb20gXCJwYXRoXCI7XG5pbXBvcnQgeyBjb21wb25lbnRUYWdnZXIgfSBmcm9tIFwibG92YWJsZS10YWdnZXJcIjtcbmltcG9ydCB7IHRhbnN0YWNrUm91dGVyR2VuZXJhdG9yIH0gZnJvbSBcIkB0YW5zdGFjay9yb3V0ZXItcGx1Z2luL3ZpdGVcIjtcblxuLy8gaHR0cHM6Ly92aXRlanMuZGV2L2NvbmZpZy9cbmV4cG9ydCBkZWZhdWx0IGRlZmluZUNvbmZpZygoeyBtb2RlIH0pID0+ICh7XG4gIC8vIEV4cG9zZSB0aGUgcnVudGltZS1tYW5hZ2VkIGJhY2tlbmQgVVJMIHRvIGJyb3dzZXIgY29kZSBhcyB3ZWxsIGFzIHRvIHRoZVxuICAvLyBkZXYgcHJveHkuIFJlbGF0aXZlIC9hcGkgVVJMcyBhcmUgZmluZSBmb3IgQVBJIGNhbGxzLCBidXQgYSBkb3dubG9hZFxuICAvLyBhbmNob3IgYnlwYXNzZXMgVml0ZSdzIHByb3h5IGFuZCB3b3VsZCBvdGhlcndpc2UgcmVzb2x2ZSAvdXBsb2FkcyBvbiB0aGVcbiAgLy8gZnJvbnRlbmQgU1BBICh3aGljaCByZXR1cm5zIGluZGV4Lmh0bWwpLlxuICBkZWZpbmU6IHtcbiAgICAnaW1wb3J0Lm1ldGEuZW52LlZJVEVfQkFDS0VORF9VUkwnOiBKU09OLnN0cmluZ2lmeShwcm9jZXNzLmVudi5CQUNLRU5EX0RFVkVMT1BNRU5UX1VSTCB8fCAnJyksXG4gIH0sXG4gIHNlcnZlcjoge1xuICAgIGFsbG93ZWRIb3N0czogdHJ1ZSxcbiAgICBob3N0OiBcIjo6XCIsXG4gICAgcG9ydDogTnVtYmVyKHByb2Nlc3MuZW52LlBPUlQpIHx8IDUxNzMsXG4gICAgcHJveHk6IHtcbiAgICAgIFwiL2FwaVwiOiB7XG4gICAgICAgIC8vIEZyb250ZW5kIGFuZCBiYWNrZW5kIHJ1biBhcyBpbmRlcGVuZGVudCBBbWF6aSBhcHBsaWNhdGlvbnMgaW4gZGV2LlxuICAgICAgICAvLyBUaGUgcnVudGltZS1wcm92aWRlZCBVUkwga2VlcHMgdGhpcyBwcm94eSBjb25uZWN0ZWQgd2l0aG91dFxuICAgICAgICAvLyBoYXJkLWNvZGluZyBhIGdlbmVyYXRlZCBwcmV2aWV3IGhvc3RuYW1lLlxuICAgICAgICB0YXJnZXQ6IHByb2Nlc3MuZW52LkJBQ0tFTkRfREVWRUxPUE1FTlRfVVJMIHx8IFwiaHR0cDovLzEyNy4wLjAuMTo4MDAwXCIsXG4gICAgICAgIGNoYW5nZU9yaWdpbjogdHJ1ZSxcbiAgICAgIH0sXG4gICAgfSxcbiAgICBobXI6IHtcbiAgICAgIG92ZXJsYXk6IGZhbHNlLFxuICAgIH0sXG4gIH0sXG4gIHBsdWdpbnM6IFtcbiAgICB0YW5zdGFja1JvdXRlckdlbmVyYXRvcigpLFxuICAgIHJlYWN0KCksXG4gICAgbW9kZSA9PT0gXCJkZXZlbG9wbWVudFwiICYmIGNvbXBvbmVudFRhZ2dlcigpLFxuICBdLmZpbHRlcihCb29sZWFuKSxcbiAgcmVzb2x2ZToge1xuICAgIGFsaWFzOiB7XG4gICAgICBcIkBcIjogcGF0aC5yZXNvbHZlKF9fZGlybmFtZSwgXCIuL3NyY1wiKSxcbiAgICB9LFxuICB9LFxufSkpO1xuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUFrTyxTQUFTLG9CQUFvQjtBQUMvUCxPQUFPLFdBQVc7QUFDbEIsT0FBTyxVQUFVO0FBQ2pCLFNBQVMsdUJBQXVCO0FBQ2hDLFNBQVMsK0JBQStCO0FBSnhDLElBQU0sbUNBQW1DO0FBT3pDLElBQU8sc0JBQVEsYUFBYSxDQUFDLEVBQUUsS0FBSyxPQUFPO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQUt6QyxRQUFRO0FBQUEsSUFDTixvQ0FBb0MsS0FBSyxVQUFVLFFBQVEsSUFBSSwyQkFBMkIsRUFBRTtBQUFBLEVBQzlGO0FBQUEsRUFDQSxRQUFRO0FBQUEsSUFDTixjQUFjO0FBQUEsSUFDZCxNQUFNO0FBQUEsSUFDTixNQUFNLE9BQU8sUUFBUSxJQUFJLElBQUksS0FBSztBQUFBLElBQ2xDLE9BQU87QUFBQSxNQUNMLFFBQVE7QUFBQTtBQUFBO0FBQUE7QUFBQSxRQUlOLFFBQVEsUUFBUSxJQUFJLDJCQUEyQjtBQUFBLFFBQy9DLGNBQWM7QUFBQSxNQUNoQjtBQUFBLElBQ0Y7QUFBQSxJQUNBLEtBQUs7QUFBQSxNQUNILFNBQVM7QUFBQSxJQUNYO0FBQUEsRUFDRjtBQUFBLEVBQ0EsU0FBUztBQUFBLElBQ1Asd0JBQXdCO0FBQUEsSUFDeEIsTUFBTTtBQUFBLElBQ04sU0FBUyxpQkFBaUIsZ0JBQWdCO0FBQUEsRUFDNUMsRUFBRSxPQUFPLE9BQU87QUFBQSxFQUNoQixTQUFTO0FBQUEsSUFDUCxPQUFPO0FBQUEsTUFDTCxLQUFLLEtBQUssUUFBUSxrQ0FBVyxPQUFPO0FBQUEsSUFDdEM7QUFBQSxFQUNGO0FBQ0YsRUFBRTsiLAogICJuYW1lcyI6IFtdCn0K
