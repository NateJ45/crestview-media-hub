// Style token gate: raw values where docs/DESIGN.md "Tokens" wants a token may only go down.
//   node scripts/ui-tokens.mjs                    check every file against its area's baseline (CI)
//   node scripts/ui-tokens.mjs --update           lower the baselines to today's numbers
//   node scripts/ui-tokens.mjs --report           per-area table, top raw values, raw-ok lines
//   node scripts/ui-tokens.mjs --report --area team   the same for one area, with its worst files
//   node scripts/ui-tokens.mjs --file <path>      every raw value in one file, with its line
// Baselines are five files in scripts/ui-tokens/ (kit, public, team, admin, academy), one line
// per file, so sessions working in different areas never edit the same one.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
	AREAS,
	KINDS,
	areaOf,
	compare,
	definedTokens,
	formatBaseline,
	measureFile,
	totals,
	unknownTokens,
	wentDown
} from './ui-tokens-lib.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'scripts', 'ui-tokens');
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name) => (flag(name) ? args[args.indexOf(name) + 1] : null);

function walk(d, kind = /\.(svelte|css)$/) {
	const out = [];
	for (const e of readdirSync(d, { withFileTypes: true })) {
		const p = join(d, e.name);
		if (e.isDirectory()) out.push(...walk(p, kind));
		else if (kind.test(e.name)) out.push(p);
	}
	return out;
}

const now = Object.fromEntries(AREAS.map((a) => [a, {}]));
const hits = [];
const allowed = [];
const homeless = [];
let styled = 0;
for (const path of walk(join(root, 'src'))) {
	const rel = relative(root, path).split(sep).join('/');
	const source = readFileSync(path, 'utf8');
	if (!rel.endsWith('.css') && !source.includes('<style')) continue;
	styled++;
	const area = areaOf(rel);
	if (!area) {
		homeless.push(rel);
		continue;
	}
	const m = measureFile(rel, source);
	if (Object.keys(m.counts).length) now[area][rel] = m.counts;
	for (const h of m.hits) hits.push({ ...h, file: rel, area });
	for (const h of m.allowed) allowed.push({ ...h, file: rel, area });
}

if (homeless.length) {
	console.error(
		'These styled files belong to no area. Add their folder to AREA_RULES in scripts/ui-tokens-lib.mjs:\n  ' +
			homeless.join('\n  ')
	);
	process.exit(1);
}

// A token nobody defines is a dropped line, so there is no baseline for it: none, ever.
const known = new Set();
for (const path of walk(join(root, 'src'), /\.(svelte|css|ts)$/))
	for (const name of definedTokens(readFileSync(path, 'utf8'))) known.add(name);
const missing = walk(join(root, 'src')).flatMap((path) =>
	unknownTokens(readFileSync(path, 'utf8'), known).map(
		(t) => `${relative(root, path).split(sep).join('/')}:${t.line}  ${t.name}`
	)
);
if (missing.length) {
	console.error(
		'These styles name a token that does not exist, so the browser drops the whole line (docs/DESIGN.md "Tokens"):\n  ' +
			missing.join('\n  ')
	);
	process.exit(1);
}

const only = option('--area');
if (only && !AREAS.includes(only)) {
	console.error(`Unknown area "${only}". Areas: ${AREAS.join(', ')}`);
	process.exit(1);
}
const areas = only ? [only] : AREAS;
const baselinePath = (area) => join(dir, `${area}.json`);
const readBaseline = (area) =>
	existsSync(baselinePath(area)) ? JSON.parse(readFileSync(baselinePath(area), 'utf8')) : null;

const one = option('--file');
if (one) {
	const rel = one.split(sep).join('/');
	for (const h of hits.filter((x) => x.file === rel))
		console.log(`${rel}:${h.line}  ${h.kind.padEnd(10)} ${h.value}`);
	for (const h of allowed.filter((x) => x.file === rel))
		console.log(`${rel}:${h.line}  ${h.kind.padEnd(10)} ${h.value}  (raw-ok: ${h.reason})`);
	process.exit(0);
}

if (flag('--report')) {
	const pad = (s, n) => String(s).padStart(n);
	console.log(`ui-tokens: ${styled} styled files\n`);
	console.log('| Area | Files | ' + KINDS.join(' | ') + ' | Total |');
	console.log('| --- | ' + '---: | '.repeat(KINDS.length + 2).trim());
	const grand = Object.fromEntries(KINDS.map((k) => [k, 0]));
	let grandFiles = 0;
	for (const area of areas) {
		const t = totals(now[area]);
		const sum = KINDS.reduce((s, k) => s + t[k], 0);
		for (const k of KINDS) grand[k] += t[k];
		grandFiles += Object.keys(now[area]).length;
		console.log(
			`| ${area} | ${Object.keys(now[area]).length} | ${KINDS.map((k) => t[k]).join(' | ')} | ${sum} |`
		);
	}
	if (areas.length > 1)
		console.log(
			`| all | ${grandFiles} | ${KINDS.map((k) => grand[k]).join(' | ')} | ${KINDS.reduce((s, k) => s + grand[k], 0)} |`
		);
	console.log('\nTop raw values per kind:');
	for (const kind of KINDS) {
		const tally = {};
		for (const h of hits)
			if (h.kind === kind && areas.includes(h.area)) tally[h.value] = (tally[h.value] ?? 0) + 1;
		const top = Object.entries(tally)
			.sort((a, b) => b[1] - a[1])
			.slice(0, 12)
			.map(([v, n]) => `${v.length > 48 ? v.slice(0, 45) + '...' : v} x${n}`);
		console.log(`  ${kind.padEnd(10)} ${top.join(' | ') || 'none'}`);
	}
	if (only) {
		console.log(`\nWorst files in ${only}:`);
		const rows = Object.entries(now[only])
			.map(([f, c]) => [f, KINDS.reduce((s, k) => s + (c[k] ?? 0), 0)])
			.sort((a, b) => b[1] - a[1])
			.slice(0, 25);
		for (const [f, n] of rows) console.log(`${pad(n, 5)}  ${f}`);
	}
	const ok = allowed.filter((h) => areas.includes(h.area));
	console.log(`\nraw-ok lines: ${ok.length}`);
	for (const h of ok) console.log(`  ${h.file}:${h.line}  ${h.kind} ${h.value}  (${h.reason})`);
	process.exit(0);
}

let failed = false;
let lower = false;
for (const area of areas) {
	const baseline = readBaseline(area);
	if (!baseline) {
		if (flag('--update')) {
			writeFileSync(baselinePath(area), formatBaseline(now[area]));
			console.log(`${area}: baseline created`);
			continue;
		}
		console.error(`${area}: no baseline at scripts/ui-tokens/${area}.json`);
		failed = true;
		continue;
	}
	const problems = compare(now[area], baseline);
	const t = totals(now[area]);
	const sum = KINDS.reduce((s, k) => s + t[k], 0);
	const was = KINDS.reduce((s, k) => s + totals(baseline)[k], 0);
	console.log(`ui-tokens ${area.padEnd(8)} raw ${sum} (baseline ${was})`);
	if (problems.length) {
		failed = true;
		console.error(`  ${area}: raw values went up\n    ` + problems.join('\n    '));
		continue;
	}
	if (wentDown(now[area], baseline)) {
		if (flag('--update')) {
			writeFileSync(baselinePath(area), formatBaseline(now[area]));
			console.log(`  ${area}: baseline lowered`);
		} else lower = true;
	}
}
if (failed) {
	console.error(
		'\nUse a token (docs/DESIGN.md "Tokens" has the raw value to token table). See the lines with\n' +
			'`node scripts/ui-tokens.mjs --file <path>`. A value that truly has no token takes\n' +
			'`/* raw-ok: reason */` on its line. The baseline is never raised.'
	);
	process.exit(1);
}
if (lower)
	console.log('Numbers went down: run `npm run ui:tokens -- --update` and commit the baseline.');
