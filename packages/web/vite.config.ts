import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { publicPages } from './public-pages.js';

const DEV_HMR_CONNECT_SRC =
  "'self' ws://localhost:* ws://127.0.0.1:* wss://localhost:* wss://127.0.0.1:*";

/** Widen connect-src for Vite HMR in dev; production build keeps index.html strict. */
function cspDevHmr(): Plugin {
  return {
    name: 'doclume-csp-dev-hmr',
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        if (!ctx.server) return html;
        return html.replace(
          /connect-src\s+[^;]+;/,
          `connect-src ${DEV_HMR_CONNECT_SRC};`,
        );
      },
    },
  };
}

export default defineConfig({
  plugins: [react(), cspDevHmr(), publicPages()],
  build: {
    // Keep self-hosted fonts compatible with font-src 'self'.
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1500,
  },
});
