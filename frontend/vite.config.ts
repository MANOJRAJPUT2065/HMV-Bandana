import path from "path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icon.svg"],
      manifest: {
        name: "HMV Hostel Hub",
        short_name: "HMV Hub",
        description:
          "Student project: girls' hostel management portal for Kirti, Pragati & Ojasvi hostels.",
        theme_color: "#5B2A86",
        background_color: "#FAF8F5",
        display: "standalone",
        start_url: "/",
        icons: [
          {
            src: "icon.svg",
            sizes: "any",
            type: "image/svg+xml",
            purpose: "any maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        navigateFallbackDenylist: [/^\/api\//, /^\/ws\//],
      },
    }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    port: 5173,
    host: true,
    proxy: {
      "/api": {
        target: process.env.VITE_PROXY_TARGET || "http://127.0.0.1:8002",
        changeOrigin: true,
      },
      "/ws": {
        target: (process.env.VITE_PROXY_TARGET || "http://127.0.0.1:8002").replace(
          /^http/,
          "ws",
        ),
        ws: true,
      },
    },
  },
});
