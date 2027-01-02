// How much code each page sends the first time it is opened (docs/PERFORMANCE.md "Budgets").
// Reads the last build: every page node's own list of scripts, plus the app's start files, gzipped.
// `npm run ui:weight` fails when a page is over its limit; `-- --list` prints every page.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const OUT = '.svelte-kit/output';
const LIMITS = JSON.parse(readFileSync('scripts/page-weight.json', 'utf8'));
if (!existsSync(`${OUT}/server/nodes`)) {
	console.error('page-weight: build first (npm run build)');
	process.exit(2);
}

const sizes = new Map();
/** Gzipped size of one built file, in bytes. */
function size(file) {
	if (!sizes.has(file))
		sizes.set(file, gzipSync(readFileSync(`${OUT}/client/${file}`), { level: 6 }).length);
	return sizes.get(file);
}

/** One node's own files, from the lists the build writes into it. */
function node(n) {
	const src = readFileSync(`${OUT}/server/nodes/${n}.js`, 'utf8');
	const list = (name) => {
		const m = new RegExp(`export const ${name} = (\\[[^\\]]*\\])`).exec(src);
		return m ? JSON.parse(m[1]) : [];
	};
	return { js: list('imports'), css: list('stylesheets') };
}

const manifest = readFileSync(`${OUT}/server/manifest-full.js`, 'utf8');
const nodes = readdirSync(`${OUT}/server/nodes`)
	.filter((f) => /^\d+\.js$/.test(f))
	.map((f) => parseInt(f, 10))
	.sort((a, b) => a - b);
const files = new Map(nodes.map((n) => [n, node(n)]));
const entry = /"?imports"?\s*:\s*(\[[^\]]*\])/.exec(manifest);
const start = entry ? JSON.parse(entry[1]) : [];

const pages = [];
for (const m of manifest.matchAll(
	/id: "([^"]+)",[\s\S]*?page: (null|\{ layouts: \[([^\]]*)\][^}]*leaf: (\d+) \})/g
)) {
	if (m[2] === 'null') continue;
	const own = [
		0,
		...m[3]
			.split(',')
			.filter((s) => s.trim())
			.map(Number),
		Number(m[4])
	];
	const js = new Set(start);
	const css = new Set();
	for (const n of own) {
		for (const f of files.get(n)?.js ?? []) js.add(f);
		for (const f of files.get(n)?.css ?? []) css.add(f);
	}
	const kb = (set) => Math.round([...set].reduce((sum, f) => sum + size(f), 0) / 102.4) / 10;
	pages.push({ id: m[1], js: kb(js), css: kb(css), files: js.size });
}
if (pages.length < 100) {
	console.error(`page-weight: only ${pages.length} pages found; the build's layout changed`);
	process.exit(2);
}

/** The limit for a page: its own line, else its area's. */
const limitOf = (id) =>
	LIMITS.pages[id] ?? LIMITS.areas[/^\/\((\w+)\)/.exec(id)?.[1] ?? 'other'] ?? LIMITS.areas.other;
pages.sort((a, b) => b.js - a.js);
if (process.argv.includes('--list'))
	for (const p of pages) console.log(`${p.js} KB js, ${p.css} KB css, ${p.files} files  ${p.id}`);
// A page with a limit of its own says how near it is on every build, so the limit can follow it down.
for (const [id, limit] of Object.entries(LIMITS.pages))
	console.log(`${id} ${pages.find((p) => p.id === id)?.js ?? 'not found'} of ${limit} KB`);
const over = pages.filter((p) => p.js > limitOf(p.id));
for (const p of over)
	console.error(`over: ${p.id} sends ${p.js} KB of script (limit ${limitOf(p.id)})`);
console.log(
	`page-weight: ${pages.length} pages, heaviest ${pages[0].js} KB (${pages[0].id}), ${over.length} over`
);
process.exit(over.length ? 1 : 0);
