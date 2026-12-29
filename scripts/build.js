import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tools } from '../lib/catalog.js';
import { workflows, packExample } from '../lib/workflows.js';
import { csv } from '../lib/io.js';

const source = (path) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
const bundled = await build({
  entryPoints: ['web/app.js'],
  platform: 'browser',
  format: 'iife',
  target: 'es2022',
  bundle: true,
  write: false,
  minify: true,
  legalComments: 'none',
  charset: 'utf8',
});
const licenses = ['zod', 'fflate']
  .map((n) => n + '\n' + source('node_modules/' + n + '/LICENSE'))
  .join('\n');
const script = (
  '/*\n' +
  source('LICENSE') +
  '\n' +
  licenses +
  '\n*/\n' +
  bundled.outputFiles[0].text
).replace(/<\/script/gi, '<\\/script');
const digest = createHash('sha256').update(script).digest('base64');
const html = source('web/shell.html')
  .replace('__CSS__', () => source('web/style.css'))
  .replace('__SCRIPT_HASH__', () => digest)
  .replace('__SCRIPT__', () => script);
writeFileSync('index.html', html);
for (const t of tools) {
  t.run(t.example);
  const dir = 'examples/' + t.slug;
  mkdirSync(dir, { recursive: true });
  writeFileSync(dir + '/input.json', JSON.stringify(t.example, null, 2) + '\n');
  const settings = {};
  for (const [k, f] of Object.entries(t.fields)) {
    if (f.type === 'rows')
      writeFileSync(dir + '/' + k + '.csv', csv(t.example[k] ?? [], Object.keys(f.fields)));
    else if (k in t.example) settings[k] = t.example[k];
  }
  if (Object.keys(t.fields).some((k) => t.fields[k].type === 'rows'))
    writeFileSync(dir + '/settings.json', JSON.stringify(settings, null, 2) + '\n');
}
mkdirSync('examples/packs', { recursive: true });
for (const w of workflows)
  writeFileSync('examples/packs/' + w.slug + '.json', JSON.stringify(packExample(w), null, 2) + '\n');
console.log(
  'Standalone index.html · ' + Buffer.byteLength(html) + ' bytes · ' + tools.length + ' examples',
);
