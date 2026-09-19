import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");

  return {
    plugins: [
      react(),
      VitePWA({
        // "prompt" et non "autoUpdate" : une nouvelle version n'est jamais appliquée dans le dos
        // de l'utilisateur. Le service worker se met en attente et l'application propose la mise
        // à jour, qui ne s'installe qu'une fois acceptée (voir components/UpdatePrompt).
        registerType: "prompt",
        includeAssets: ["favicon.svg"],
        // Active le service worker aussi en développement (`npm run dev`) : l'application est
        // utilisée en mode dev sur cette machine (pas de build de production), le mode hors-ligne
        // doit donc fonctionner directement là où elle tourne réellement.
        devOptions: { enabled: true, type: "module" },
        manifest: {
          name: "Inventaire Costumes",
          short_name: "Inventaire",
          description: "Gestion centralisée de l'inventaire de costumes d'une association",
          theme_color: "#1f2937",
          background_color: "#ffffff",
          display: "standalone",
          start_url: "/",
          icons: [
            { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
            { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
          ],
        },
        workbox: {
          // La coquille applicative (JS/CSS/HTML) est précachée automatiquement. Les données
          // métier (API) ne passent PAS par le cache du service worker : elles sont gérées par
          // TanStack Query (cache persistant + file d'actions en attente), voir context/OfflineContext.
          navigateFallbackDenylist: [/^\/api\//],
          runtimeCaching: [
            {
              urlPattern: /^\/api\//,
              handler: "NetworkOnly",
            },
          ],
        },
      }),
    ],
    server: {
      port: 5173,
      proxy: {
        "/api": {
          target: env.VITE_API_PROXY_TARGET || "http://localhost:3001",
          changeOrigin: true,
        },
      },
    },
  };
});
