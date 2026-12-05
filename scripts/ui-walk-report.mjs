// Turns the measurements of `npm run ui:walk -- ... --out <dir>` (walk.json) into the lists the
// audit reads (docs/HUB-AUDIT-2026-12-05.md):
//   node scripts/ui-walk-report.mjs <dir>
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
const dir = process.argv[2];
const rows = JSON.parse(readFileSync(join(dir, 'walk.json'), 'utf8'));
const m = rows.filter((r) => r.w && !r.evalFail);
const key = (r) => `${r.role} ${r.path}`;
const pagesN = new Set(m.map(key)).size;
console.log('measured loads', m.length, 'pages', pagesN);
const skipped = rows.filter((r) => !r.w);
console.log('not reached (status/redirect):', skipped.length);
const by = (arr, f) => arr.reduce((a, r) => ((a[f(r)] = a[f(r)] || []).push(r), a), {});
const top = (arr, n = 12) => arr.slice(0, n);
const sec = (t) => console.log('\n## ' + t);

sec('console errors');
for (const r of m.filter((r) => r.errors?.length)) console.log(key(r), '|', r.errors[0]);

sec('horizontal scroll (px) by width');
for (const r of m.filter((r) => r.hscroll)) console.log(r.w, key(r), r.hscroll);

sec('content clipped past right edge, no scroll (count of elements)');
const clip = by(
	m.filter((r) => !r.hscroll && r.offRight > 0),
	key
);
for (const [k, v] of Object.entries(clip))
	console.log(k, v.map((r) => `${r.w}:${r.offRight}`).join(' '));

sec('no PageHeader (.ph) and h1 count != 1 at 1280');
for (const r of m.filter((r) => r.w === 1280 && r.role !== 'out' && (!r.ph || r.h1n !== 1)))
	console.log(key(r), 'ph', r.ph, 'h1', r.h1n, r.h1size);

sec('h1 size distribution per width (signed in)');
for (const w of [320, 375, 768, 1024, 1280, 1440, 1920]) {
	const c = {};
	for (const r of m.filter((r) => r.w === w && r.role !== 'out' && r.h1size))
		c[r.h1size] = (c[r.h1size] || 0) + 1;
	console.log(w, JSON.stringify(c));
}
sec('h1 left offset in main distribution per width (signed in)');
for (const w of [375, 768, 1024, 1280, 1920]) {
	const c = {};
	for (const r of m.filter((r) => r.w === w && r.role !== 'out' && r.h1left != null))
		c[r.h1left] = (c[r.h1left] || 0) + 1;
	console.log(w, JSON.stringify(c));
}
sec('h1 left outliers at 1280 and 375 (not the modal value)');
for (const w of [375, 1280]) {
	const set = m.filter((r) => r.w === w && r.role !== 'out' && r.h1left != null);
	const c = {};
	for (const r of set) c[r.h1left] = (c[r.h1left] || 0) + 1;
	const mode = +Object.entries(c).sort((a, b) => b[1] - a[1])[0][0];
	for (const r of set.filter((r) => Math.abs(r.h1left - mode) > 2))
		console.log(w, key(r), r.h1left, '(mode', mode + ')');
}
sec('left gutter (content left edge in main) distribution per width');
for (const w of [320, 375, 768, 1024, 1280, 1440, 1920]) {
	const c = {};
	for (const r of m.filter((r) => r.w === w && r.role !== 'out' && r.gutL != null))
		c[r.gutL] = (c[r.gutL] || 0) + 1;
	console.log(
		w,
		JSON.stringify(
			Object.fromEntries(
				Object.entries(c)
					.sort((a, b) => b[1] - a[1])
					.slice(0, 8)
			)
		)
	);
}
sec('card padding variants per width');
for (const w of [375, 768, 1280, 1920]) {
	const c = {};
	for (const r of m.filter((r) => r.w === w && r.role !== 'out'))
		for (const p of r.cardPad || []) c[p] = (c[p] || 0) + 1;
	console.log(w, JSON.stringify(c));
}
sec('surface radii variants (pages using each) at 1280');
{
	const c = {};
	for (const r of m.filter((r) => r.w === 1280 && r.role !== 'out'))
		for (const p of r.radii || []) c[p] = (c[p] || 0) + 1;
	console.log(JSON.stringify(c));
	const odd = Object.entries(c)
		.filter(([, n]) => n <= 6)
		.map(([k]) => k);
	for (const r of m.filter(
		(r) => r.w === 1280 && r.role !== 'out' && (r.radii || []).some((x) => odd.includes(x))
	))
		console.log(' odd radius', key(r), r.radii.filter((x) => odd.includes(x)).join(','));
}
sec('width unused: content uses < 60% of main at 1440/1920 (signed in)');
for (const r of m
	.filter(
		(r) => (r.w === 1920 || r.w === 1440) && r.role !== 'out' && r.used != null && r.used < 0.6
	)
	.sort((a, b) => a.used - b.used))
	console.log(r.w, key(r), r.used, 'pages', r.pages);
sec('long scroll: > 3.5 screens at 1280 (signed in)');
for (const r of m
	.filter((r) => r.w === 1280 && r.role !== 'out' && r.pages > 3.5)
	.sort((a, b) => b.pages - a.pages))
	console.log(key(r), r.pages, 'used', r.used);
sec('long scroll: > 6 screens at 375');
for (const r of top(
	m.filter((r) => r.w === 375 && r.role !== 'out' && r.pages > 6).sort((a, b) => b.pages - a.pages),
	30
))
	console.log(key(r), r.pages);
sec('tablet band: 768 and 1024 pages with clipped/hscroll/unused<0.7');
for (const r of m.filter(
	(r) =>
		(r.w === 768 || r.w === 1024) &&
		r.role !== 'out' &&
		(r.hscroll || r.offRight > 0 || (r.used != null && r.used < 0.7))
))
	console.log(r.w, key(r), 'hs', r.hscroll, 'off', r.offRight, 'used', r.used);
sec('small targets (count >= 3) by page at 375 and 1280');
for (const w of [375, 1280])
	for (const r of top(
		m.filter((r) => r.w === w && r.small >= 3).sort((a, b) => b.small - a.small),
		25
	))
		console.log(w, key(r), r.small, r.smallEx.join(' '));
sec('tiny text (<13px) count >= 3 at 375');
for (const r of top(
	m.filter((r) => r.w === 375 && r.tiny >= 3).sort((a, b) => b.tiny - a.tiny),
	25
))
	console.log(key(r), r.tiny);
sec('fonts seen (signed in) -> pages');
{
	const c = {};
	for (const r of m.filter((r) => r.w === 1280 && r.role !== 'out'))
		for (const f of r.fonts || []) (c[f] = c[f] || []).push(key(r));
	for (const [f, v] of Object.entries(c))
		console.log(f, v.length, v.length < 12 ? v.join(' ; ') : '');
}
sec('tab strips with > 5 tabs, or more than one tab strip');
for (const r of m.filter(
	(r) => r.w === 1280 && r.role !== 'out' && (r.tabMax > 5 || r.tablists > 1)
))
	console.log(key(r), 'strips', r.tablists, 'max tabs', r.tabMax);
sec('more than one fixed bottom bar at 375');
for (const r of m.filter((r) => r.w === 375 && r.fixedBottom > 1))
	console.log(key(r), r.fixedBottom);
sec('thin pages: < 40 words in main at 1280 (empty-looking)');
for (const r of m.filter((r) => r.w === 1280 && r.role !== 'out' && r.words < 40))
	console.log(key(r), r.words, 'empty-els', r.empty);
sec('truncated text (ellipsis) >= 4 at 375');
for (const r of top(
	m.filter((r) => r.w === 375 && r.truncated >= 4).sort((a, b) => b.truncated - a.truncated),
	20
))
	console.log(key(r), r.truncated);
sec('not reached');
for (const r of skipped) console.log(r.role, r.path, r.status ?? r.fail, r.redirected ?? '');
