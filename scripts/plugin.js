import { build } from 'esbuild';
import { readFileSync, readdirSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';

const folder = 'plugins/dcfg-field-tools';
mkdirSync(folder + '/server/data', { recursive: true });
copyFileSync('data/protocols.json', folder + '/server/data/protocols.json');
copyFileSync('LICENSE', folder + '/LICENSE');
const pack = await build({
  entryPoints: ['index.js'],
  bundle: true,
  treeShaking: true,
  metafile: true,
  platform: 'node',
  format: 'esm',
  minify: true,
  legalComments: 'inline',
  target: 'node20',
  outfile: folder + '/server/index.mjs',
  banner: {
    js: 'import {createRequire as _makeRequire} from "node:module"; const require=_makeRequire(import.meta.url);',
  },
});
const licenses = new Set();
for (const file of Object.keys(pack.metafile.inputs)) {
  const match = file.match(/^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//);
  if (match) licenses.add(match[1]);
}
const notices = [];
for (const location of [...licenses].sort()) {
  const file = readdirSync(location).find((n) => /^(license|licence|copying)(?:\..*)?$/i.test(n));
  if (!file) throw new Error('Missing license for ' + location);
  const info = JSON.parse(readFileSync(location + '/package.json', 'utf8'));
  notices.push(info.name + ' ' + info.version + '\n' + readFileSync(location + '/' + file, 'utf8'));
}
writeFileSync(folder + '/server/THIRD-PARTY-NOTICES.txt', notices.join('\n\n'));
console.log('Portable MCP bundled with ' + licenses.size + ' dependency notices.');
