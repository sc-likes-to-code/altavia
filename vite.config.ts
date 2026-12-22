import { defineConfig } from 'vite';
declare const process: { env: Record<string, string | undefined> };
// The page also appears at /altavia on the portfolio domain, so every file is addressed at its home on GitHub Pages:
// the portfolio's host then only passes on the page itself. Set ALTAVIA_BASE to host the game somewhere else.
const home = process.env.ALTAVIA_BASE ?? 'https://sc-likes-to-code.github.io/altavia/';
export default defineConfig(({ command }) => ({ base: command === 'build' ? home : '/', build: { target: 'es2022', chunkSizeWarningLimit: 2000, assetsInlineLimit: 0 }, server: { host: true } }));
