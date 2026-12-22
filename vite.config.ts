import { defineConfig } from 'vite';
// Served from /altavia on GitHub Pages and on the portfolio domain, with or without a trailing slash.
export default defineConfig(({ command }) => ({ base: command === 'build' ? '/altavia/' : '/', build: { target: 'es2022', chunkSizeWarningLimit: 2000, assetsInlineLimit: 0 }, server: { host: true } }));
