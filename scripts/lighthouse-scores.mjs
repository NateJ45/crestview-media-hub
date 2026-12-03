// Prints the Lighthouse scores in a .lighthouseci folder as a Markdown table: the median of the runs
// per page, with every run in brackets. The Lighthouse workflow adds it to the job summary.
//
// Usage: node scripts/lighthouse-scores.mjs [.lighthouseci]
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2] ?? '.lighthouseci';
const files = readdirSync(dir).filter((f) => f.startsWith('lhr-') && f.endsWith('.json'));
const CATS = ['performance', 'accessibility', 'best-practices', 'seo'];
/** @type {Record<string, Record<string, number>[]>} */
const byPage = {};
for (const f of files) {
	const r = JSON.parse(readFileSync(join(dir, f), 'utf8'));
	const page = new URL(r.requestedUrl).pathname;
	(byPage[page] ??= []).push(
		Object.fromEntries(CATS.map((c) => [c, Math.round((r.categories[c]?.score ?? 0) * 100)]))
	);
}
const median = (/** @type {number[]} */ xs) =>
	[...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

console.log('| Page | ' + CATS.join(' | ') + ' |');
console.log('| --- |' + CATS.map(() => ' --- |').join(''));
for (const [page, runs] of Object.entries(byPage).sort()) {
	const cells = CATS.map((c) => {
		const xs = runs.map((r) => r[c]);
		return `${median(xs)} (${xs.join(', ')})`;
	});
	console.log(`| ${page} | ${cells.join(' | ')} |`);
}
if (!files.length) console.log('| (no runs) |' + CATS.map(() => ' |').join(''));
