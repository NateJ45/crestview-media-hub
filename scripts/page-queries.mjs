// How many times each signed-in page asks the database (docs/PERFORMANCE.md "Budgets"). Against a
// running LOCAL fixture server with `npm run dev:seed` in it:
//
//   npm run ui:queries -- --url http://127.0.0.1:4391 --coord <cookie> --volunteer <cookie>
//                         [--only /my,/admin] [--update]
//
// Each page in scripts/ui-routes.mjs is asked for as a tap asks for it (`__data.json`), four times,
// and the smallest count from `Server-Timing` is the page's own: the first asks fill the Worker's
// kept copies. A page over its line in scripts/page-queries.json fails (exit 1). Times are not
// judged: a CI machine's are noise, and the number of reads is what grows unnoticed. `--update`
// lowers lines (and adds new pages); raising one is an edit by hand, with a reason in the PR.
import { readFileSync, writeFileSync } from 'node:fs';
import { SIGNED_IN_ROUTES } from './ui-routes.mjs';

const FILE = new URL('./page-queries.json', import.meta.url);
/** Room for a page whose streamed counts land on either side of the count. */
const SLACK = 4;
const arg = (name) => {
	const i = process.argv.indexOf(`--${name}`);
	return i >= 0 ? process.argv[i + 1] : undefined;
};
const base = (arg('url') ?? '').replace(/\/$/, '');
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) {
	console.error('usage: npm run ui:queries -- --url http://127.0.0.1:PORT --coord C --volunteer C');
	process.exit(64);
}
const only = (arg('only') ?? '').split(',').filter(Boolean);
const limits = JSON.parse(readFileSync(FILE, 'utf8'));
const problems = [];
let checked = 0;

/** One page's count: the smallest of four asks, or null when it does not open as data. */
async function count(path, token) {
	const url = new URL(base + path);
	url.pathname = `${url.pathname.replace(/\/$/, '')}/__data.json`;
	let least = null;
	let session = '';
	for (let i = 0; i < 4; i++) {
		const cookie = `better-auth.session_token=${token}${session ? `; ${session}` : ''}`;
		const res = await fetch(url, { headers: { cookie }, redirect: 'manual' });
		const set = res.headers.getSetCookie().find((c) => c.includes('better-auth.session_data='));
		if (set) session = set.split(';')[0];
		await res.arrayBuffer();
		const n = /(\d+) queries/.exec(res.headers.get('server-timing') ?? '')?.[1];
		if (res.status !== 200 || n === undefined) return null;
		least = Math.min(least ?? Infinity, Number(n));
	}
	return least;
}

for (const who of ['volunteer', 'coord']) {
	const token = arg(who);
	if (!token) continue;
	limits[who] ??= {};
	for (const path of SIGNED_IN_ROUTES[who]) {
		if (only.length && !only.includes(path)) continue;
		const n = await count(path, token);
		if (n === null) {
			problems.push(`${who} ${path}: no count (did not open)`);
			continue;
		}
		checked++;
		const limit = limits[who][path];
		if (process.argv.includes('--update')) {
			if (limit === undefined || n < limit) limits[who][path] = n;
		} else if (limit === undefined)
			problems.push(`${who} ${path}: ${n} reads, no line yet (--update)`);
		else if (n > limit + SLACK) problems.push(`${who} ${path}: ${n} reads (limit ${limit})`);
	}
}
if (process.argv.includes('--update'))
	writeFileSync(FILE, `${JSON.stringify(limits, null, '\t')}\n`);
for (const p of problems) console.error(`over: ${p}`);
console.log(`page-queries: ${checked} pages checked, ${problems.length} over`);
process.exit(problems.length ? 1 : 0);
