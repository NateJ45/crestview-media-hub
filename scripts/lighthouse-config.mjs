// Writes the Wrangler config the Lighthouse workflow previews with (.github/workflows/lighthouse.yml):
// wrangler.jsonc without its remote-only bindings, so `wrangler dev` starts in CI with no Cloudflare
// login. The Workers AI binding always runs remotely and would need a token; the public pages never
// call it. Everything else stays local (an empty D1, so public pages draw their code defaults).
// Paths become absolute because the copy lives in .lighthouseci/, not beside wrangler.jsonc.
//
// Usage: node scripts/lighthouse-config.mjs   (prints the path it wrote)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ts from 'typescript';

const root = process.cwd();
const { config, error } = ts.parseConfigFileTextToJson(
	'wrangler.jsonc',
	readFileSync(resolve(root, 'wrangler.jsonc'), 'utf8')
);
if (error || !config) throw new Error('wrangler.jsonc did not parse');

delete config.ai;
delete config.$schema;
// Adapter-cloudflare 9 writes the Worker entry (and its no_bundle and module rules) into
// .svelte-kit/cloudflare/worker/wrangler.json, so take them from there.
const built = resolve(root, '.svelte-kit/cloudflare/worker');
const gen = JSON.parse(readFileSync(resolve(built, 'wrangler.json'), 'utf8'));
config.main = resolve(built, gen.main);
if (gen.no_bundle) config.no_bundle = gen.no_bundle;
if (gen.rules) config.rules = gen.rules;
// The generated config points assets at the built client folder (../client), not the whole output.
if (config.assets) config.assets.directory = resolve(built, gen.assets?.directory ?? '../client');
for (const db of config.d1_databases ?? []) {
	if (db.migrations_dir) db.migrations_dir = resolve(root, db.migrations_dir);
}

const dir = resolve(root, '.lighthouseci');
mkdirSync(dir, { recursive: true });
const out = resolve(dir, 'wrangler.json');
writeFileSync(out, JSON.stringify(config, null, '\t'));
console.log(out);
