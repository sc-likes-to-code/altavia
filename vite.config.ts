import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
declare const process: { env: Record<string, string | undefined> };
// The page also appears at /altavia on the portfolio domain, so every file is addressed at its home on GitHub Pages:
// the portfolio's host then only passes on the page itself. Set ALTAVIA_BASE to host the game somewhere else.
const home = process.env.ALTAVIA_BASE ?? 'https://sc-likes-to-code.github.io/altavia/';
/** Puts the wordmark and the road's height profile straight into the page, so the opening is there before any script runs. */
const opening = { name: 'opening', transformIndexHtml: { order: 'pre' as const, handler: (html: string) => { const P = JSON.parse(readFileSync('src/ui/profile.json', 'utf8')), n = P.h.length - 1, line = P.h.map((h: number, i: number) => `${i ? 'L' : 'M'}${(i / n * 1000).toFixed(1)} ${(100 - h).toFixed(1)}`).join(''); return html.replace('<!--word-->', readFileSync('src/ui/word.svg', 'utf8').trim()).replace(/<!--(land|line)-->/g, (_, k) => `<svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><path d="${line}${k === 'land' ? 'V101H0z' : ''}"/></svg>`).replace('<!--places-->', P.at.map((s: any) => `<i style="left:${s.a * 100}%;bottom:${P.h[Math.round(s.a * n)]}%"></i>`).join('')); } } };
export default defineConfig(({ command }) => ({ base: command === 'build' ? home : '/', plugins: [opening], build: { target: 'es2022', chunkSizeWarningLimit: 2000, assetsInlineLimit: 0 }, server: { host: true } }));
