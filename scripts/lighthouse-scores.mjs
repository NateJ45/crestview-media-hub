// Prints the Lighthouse scores in a .lighthouseci folder as a Markdown table: the median of the runs
// per page, with every run in brackets, then every failed accessibility, best-practices or SEO
// audit with the elements it names. The Lighthouse workflow adds it to the job summary.
//
// Usage: node scripts/lighthouse-scores.mjs [.lighthouseci]
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2] ?? '.lighthouseci';
const files = readdirSync(dir).filter((f) => f.startsWith('lhr-') && f.endsWith('.json'));
const CATS = ['performance', 'accessibility', 'best-practices', 'seo'];
/** @type {Record<string, Record<string, number>[]>} */
const byPage = {};
/** @type {Map<string, string>} */
const failed = new Map();
for (const f of files) {
	const r = JSON.parse(readFileSync(join(dir, f), 'utf8'));
	const page = new URL(r.requestedUrl).pathname;
	for (const c of CATS.slice(1)) {
		for (const ref of r.categories[c]?.auditRefs ?? []) {
			const a = r.audits[ref.id];
			if (!ref.weight || a.score === null || a.score >= 1) continue;
			const items = (a.details?.items ?? [])
				.slice(0, 3)
				.map((i) => '`' + String(i.node?.snippet ?? i.url ?? '').slice(0, 120) + '`')
				.join(', ');
			failed.set(`${page} ${ref.id}`, `- ${page}: ${c} \`${ref.id}\` ${a.title}. ${items}`);
		}
	}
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
if (failed.size) console.log(['', '**Failed audits**', '', ...failed.values()].join('\n'));
