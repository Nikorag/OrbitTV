// Bundles src/lib/setupSeal.ts (and the cipher it uses) into one line of plain JavaScript, kept as text in
// src/lib/setupSeal.generated.ts, for the page the TV serves to a phone. That page loads nothing from anywhere else,
// and the TV's engine can't turn a compiled function back into source, so the text has to exist beforehand.
//   npm run build:setup-seal
import { build } from 'esbuild';
import { writeFile } from 'node:fs/promises';

const out = await build({ entryPoints: ['src/lib/setupSeal.ts'], bundle: true, minify: true, write: false, format: 'iife', globalName: 'OrbitSeal', target: 'es2020', legalComments: 'none', charset: 'ascii' });
const js = out.outputFiles[0].text.trim();
if (/<\/script|<!--/i.test(js)) throw new Error('The bundle would end the <script> it is placed in');
await writeFile('src/lib/setupSeal.generated.ts', `// Made by scripts/build-setup-seal.mjs from setupSeal.ts. Do not edit.
// Includes @noble/ciphers, (c) Paul Miller (paulmillr.com), MIT licence.
export const SETUP_SEAL_JS = ${JSON.stringify(js)};
`);
console.log(`setupSeal.generated.ts: ${js.length} bytes`);
