// Bundles a TypeScript test and runs it. usage: node tests/run.mjs name
import { rolldown } from 'rolldown'; const n = process.argv[2] || 'drive'; const b = await rolldown({ input: `tests/${n}.ts`, platform: 'node', logLevel: 'silent' }); await b.write({ file: `node_modules/.cache/${n}.mjs`, format: 'esm' }); await import(`../node_modules/.cache/${n}.mjs`);
