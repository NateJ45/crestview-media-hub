// Instant revisits: which pages may show an earlier copy first, and the in-tab store.
// Placeholder paths and data only.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
	createInstantFetch,
	FRESH_HEADER,
	isInstantMemory,
	isInstantSaved,
	isQuietWrite,
	narrowData,
	sameData,
	WARM_PATHS,
	WHO_HEADER,
	REFRESH_MAX
} from './instant';
import { KEPT_MAX_PAGES, ofBuild, trimKept, type CopyStore, type KeptCopy } from './instant-store';

import { RECORDS_ON_OPEN } from './nav-pending';

const ORIGIN = 'https://hub.example';

describe('what may show an earlier copy', () => {
	it('never lists a page someone acts on', () => {
		for (const p of [
			'/my',
			'/my/schedule/next',
			'/my/schedule/next?tab=order',
			'/my/checklist',
			'/my/checklist/abc',
			'/my/here',
			'/my/cant-make-it',
			'/my/swap',
			'/my/check-in',
			'/my/problem',
			'/my/details',
			'/my/settings',
			'/my/for-you',
			'/my/learn/c/course-a/quiz',
			'/my/learn/c/course-a/quiz/exam',
			'/admin/media',
			'/admin/media/abc',
			'/admin/staff',
			'/admin/emails',
			'/admin/content/jobs/sound',
			'/admin/content/links/list',
			'/admin/wiki/abc',
			'/admin/pages/home',
			'/admin/courses/review',
			'/admin/courses/course-a',
			'/admin/news/slug',
			'/admin/panic/card',
			'/admin/search',
			'/admin/recap',
			'/admin/feedback',
			'/my/learn/paths',
			'/my/learn/c/course-a',
			'/my/learn/c/course-a/lesson-1',
			'/my/learn/practice/drill',
			'/my/learn/desk',
			'/my/learn/panels',
			'/my/learn/panels/atem-sdi-pro-iso',
			'/my/shoots',
			'/my/series',
			'/my/gear/item-1',
			'/search',
			'/wiki/library/record',
			'/admin',
			'/admin/schedule',
			'/admin/roster',
			'/admin/setup',
			'/admin/people',
			'/admin/people/Sam',
			'/admin/enquiries',
			'/admin/faults',
			'/admin/shoots',
			'/admin/events',
			'/admin/training',
			'/admin/away',
			'/admin/live',
			'/admin/draft',
			'/sign-in',
			'/go/cant/token'
		]) {
			expect(isInstantMemory(p), p).toBe(false);
			expect(isInstantSaved(p), p).toBe(false);
		}
	});

	it('keeps the disk copy to guides and "Something\'s wrong"', () => {
		expect(isInstantSaved('/wiki')).toBe(true);
		expect(isInstantSaved('/wiki/some/guide')).toBe(true);
		expect(isInstantSaved('/my/help')).toBe(true);
		expect(isInstantSaved('/my/tools')).toBe(false);
		expect(isInstantSaved('/admin/content')).toBe(false);
		expect(isInstantSaved('/my/schedule')).toBe(false);
	});

	it('allows read pages in memory only', () => {
		for (const p of [
			'/my/tools',
			'/my/schedule',
			'/my/learn/library',
			'/admin/content',
			'/my/brand',
			'/admin/all'
		]) {
			expect(isInstantMemory(p), p).toBe(true);
			expect(isInstantSaved(p), p).toBe(false);
		}
	});

	it('only lists a page in memory while it has no form of its own', () => {
		// The two left from 2026-12-05 are read pages: no actions in the load file, no form on
		// the page. If one grows a form, take it off the list (a refresh could re-seed a field).
		const pages = ['(team)/my/brand', '(admin)/admin/all'];
		for (const p of pages) {
			const server = readFileSync(`src/routes/${p}/+page.server.ts`, 'utf8');
			const view = readFileSync(`src/routes/${p}/+page.svelte`, 'utf8');
			expect(server, p).not.toContain('export const actions');
			expect(view, p).not.toMatch(/<form|use:enhance|bind:value/);
		}
	});

	it('the sub-pages of the new ones still load fresh', () => {
		for (const p of ['/my/series/abc', '/my/brand/logos', '/admin/all/x', '/my/galleries'])
			expect(isInstantMemory(p), p).toBe(false);
	});
});

function harness(initial: Record<string, string>) {
	let now = 1000;
	const calls: { url: string; fresh: boolean; method: string }[] = [];
	const data = { ...initial };
	const fresh: string[] = [];
	const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
		const url = new URL(String(input), ORIGIN);
		const headers = new Headers(init?.headers);
		calls.push({
			url: url.pathname,
			fresh: headers.has(FRESH_HEADER),
			method: init?.method ?? 'GET'
		});
		return new Response(data[url.pathname] ?? 'x', {
			headers: { 'content-type': 'application/json', [WHO_HEADER]: who }
		});
	}) as typeof fetch;
	let who = 'mark-a';
	const inst = createInstantFetch({
		fetch: fetcher,
		now: () => now,
		origin: ORIGIN,
		onFresh: (p) => fresh.push(p)
	});
	return {
		inst,
		calls,
		data,
		fresh,
		tick: (ms: number) => (now += ms),
		setWho: (w: string) => (who = w)
	};
}
const settle = () => new Promise((r) => setTimeout(r, 0));
const get = (h: ReturnType<typeof harness>, path: string) =>
	h.inst.fetch(`${ORIGIN}${path}/__data.json?x-sveltekit-invalidated=01`);

describe('the in-tab store', () => {
	it('answers a revisit from memory, then asks for fresh and says when it differs', async () => {
		const h = harness({ '/admin/content/__data.json': 'v1' });
		expect(await (await get(h, '/admin/content')).text()).toBe('v1');
		await settle();
		h.data['/admin/content/__data.json'] = 'v2';
		const second = await get(h, '/admin/content');
		expect(await second.text()).toBe('v1'); // shown at once, without waiting for the network
		await settle();
		expect(h.calls.at(-1)).toMatchObject({ fresh: true });
		expect(h.fresh).toEqual(['/admin/content']);
		// The store now holds v2: the next visit shows it.
		expect(await (await get(h, '/admin/content')).text()).toBe('v2');
	});

	it('does not announce a refresh when nothing changed', async () => {
		const h = harness({ '/admin/content/__data.json': 'same' });
		await get(h, '/admin/content');
		await settle();
		await get(h, '/admin/content');
		await settle();
		expect(h.fresh).toEqual([]);
	});

	it('loads fresh after the copy is ten minutes old', async () => {
		const h = harness({ '/admin/content/__data.json': 'v1' });
		await get(h, '/admin/content');
		await settle();
		h.data['/admin/content/__data.json'] = 'v2';
		h.tick(10 * 60_000 + 1);
		expect(await (await get(h, '/admin/content')).text()).toBe('v2');
	});

	it('keeps pages that are not on the list out of the read-page store', async () => {
		const h = harness({ '/admin/schedule/__data.json': 'v1', '/my/__data.json': 'v1' });
		for (const p of ['/admin/schedule', '/my']) {
			await get(h, p);
			await settle();
			h.data[`${p}/__data.json`] = 'v2';
			expect(await (await get(h, p)).text()).toBe('v2');
		}
		expect(h.inst.size()).toBe(0);
	});

	it('drops every copy when anything is written', async () => {
		const h = harness({ '/admin/content/__data.json': 'v1' });
		await get(h, '/admin/content');
		await settle();
		expect(h.inst.size()).toBe(1);
		await h.inst.fetch(`${ORIGIN}/admin/content?/save`, { method: 'POST', body: 'x' });
		expect(h.inst.size()).toBe(0);
	});

	it('never keeps an answer that set out before a write was done', async () => {
		// A slow read of the page is out when something on it is deleted: it must not come back as
		// the page's copy, or the reload after the delete draws the deleted thing again first.
		let page = 'with the service';
		const waiting: (() => void)[] = [];
		const inst = createInstantFetch({
			fetch: ((input: RequestInfo | URL, init?: RequestInit) => {
				const body = page;
				const answer = () =>
					new Response(init?.method === 'POST' ? 'ok' : body, {
						headers: { 'content-type': 'application/json', [WHO_HEADER]: 'mark-a' }
					});
				return new Promise<Response>((done) => {
					if (String(input).includes('slow')) waiting.push(() => done(answer()));
					else done(answer());
				});
			}) as typeof fetch,
			now: () => 1000,
			origin: ORIGIN,
			onFresh: () => {}
		});
		const at = `${ORIGIN}/my/schedule/__data.json`;
		// Out before the write leaves, and another while the write is under way.
		const before = inst.fetch(`${at}?slow=1`);
		const write = inst.fetch(`${ORIGIN}/my/schedule?/slow`, { method: 'POST' });
		await settle();
		const during = inst.fetch(`${at}?slow=1`);
		await settle();
		waiting.splice(0, 1)[0]();
		await (await before).text();
		await settle();
		page = 'without it';
		waiting.splice(0, 1)[0]();
		await write;
		waiting.splice(0, 1)[0]();
		await (await during).text();
		await settle();
		expect(inst.size()).toBe(0);
		expect(inst.backSize()).toBe(0);
		expect(await (await inst.fetch(at)).text()).toBe('without it');
	});

	it('keeps the copies through a background mark or a chat message', async () => {
		const h = harness({ '/admin/content/__data.json': 'v1' });
		await get(h, '/admin/content');
		await settle();
		for (const p of ['/my/home/mark', '/tours/mark', '/my/chat/api', '/my/learn/reading'])
			await h.inst.fetch(`${ORIGIN}${p}`, { method: 'POST', body: 'x' });
		expect(h.inst.size()).toBe(1);
	});

	it('a form, a tick or a sign-out is never a quiet write', () => {
		for (const p of [
			'/my?/confirm',
			'/my',
			'/my/checklist/ticks',
			'/admin/schedule',
			'/admin/thanks',
			'/api/auth/sign-out',
			'/my/learn/practice/result',
			'/feedback',
			'/live/help'
		])
			expect(isQuietWrite(p.split('?')[0]), p).toBe(false);
	});

	it('gets ready only pages that may show a copy and record nothing on open', () => {
		for (const p of WARM_PATHS) expect(isInstantMemory(p), p).toBe(true);
		for (const p of RECORDS_ON_OPEN) expect(WARM_PATHS).not.toContain(p);
	});

	it('drops every copy when a different person answers', async () => {
		const h = harness({ '/admin/content/__data.json': 'v1', '/admin/media/__data.json': 'm1' });
		await get(h, '/admin/content');
		await settle();
		h.setWho('mark-b');
		await get(h, '/admin/media');
		await settle();
		// The first person's copy is gone; the second person's page is kept for Back only.
		expect(h.inst.size()).toBe(0);
		expect(h.inst.backSize()).toBe(1);
	});

	it('skips the store and asks for fresh for a moment after a refresh begins', async () => {
		const h = harness({ '/admin/content/__data.json': 'v1' });
		await get(h, '/admin/content');
		await settle();
		h.data['/admin/content/__data.json'] = 'v2';
		h.inst.beginRefresh('/admin/content');
		expect(await (await get(h, '/admin/content')).text()).toBe('v2');
		expect(h.calls.at(-1)).toMatchObject({ fresh: true });
	});

	it('still answers another page from its copy while one page refreshes', async () => {
		const h = harness({ '/admin/content/__data.json': 'h1', '/admin/wiki/__data.json': 'r1' });
		await get(h, '/admin/content');
		await get(h, '/admin/wiki');
		await settle();
		h.data['/admin/wiki/__data.json'] = 'r2';
		h.inst.beginRefresh('/admin/content');
		expect(await (await get(h, '/admin/wiki')).text()).toBe('r1');
	});

	it('never keeps a redirect, an error or a copy the worker marked stale', async () => {
		const h = harness({
			'/admin/content/__data.json': '{"type":"redirect","location":"/sign-in"}',
			'/admin/media/__data.json': '{"type":"error"}'
		});
		await get(h, '/admin/content');
		await get(h, '/admin/media');
		await settle();
		expect(h.inst.size()).toBe(0);
	});

	it('leaves other origins and other files alone', async () => {
		const h = harness({});
		await h.inst.fetch('https://other.example/admin/content/__data.json');
		await h.inst.fetch(`${ORIGIN}/api/thing`);
		await settle();
		expect(h.inst.size()).toBe(0);
	});
});

// Back and Forward (2026-12-10). Page data shaped like SvelteKit's: one node per layout and the
// page, a skipped node where the request's invalidated pattern has a 0.
const node = (v: string) => ({ type: 'data', data: [v] });
const dataBody = (...nodes: unknown[]) => JSON.stringify({ type: 'data', nodes });

function backHarness(pages: Record<string, string>, kept: CopyStore | null = null) {
	let who = 'mark-a';
	let shared = false;
	let now = 1000;
	const calls: { url: string; fresh: boolean }[] = [];
	const events: string[] = [];
	const data = { ...pages };
	// A check behind a copy (x-cv-fresh) waits for this while it is set.
	let gate: Promise<void> | null = null;
	const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
		const url = new URL(String(input), ORIGIN);
		if (gate && new Headers(init?.headers).has(FRESH_HEADER)) await gate;
		calls.push({
			url: url.pathname + url.search,
			fresh: new Headers(init?.headers).has(FRESH_HEADER)
		});
		const mask = url.searchParams.get('x-sveltekit-invalidated');
		const page = data[url.pathname] ?? 'x';
		const nodes = [node('root'), node('frame'), node(page)];
		return new Response(
			dataBody(...nodes.map((n, i) => (mask && mask[i] !== '1' ? { type: 'skip' } : n))),
			{
				headers: {
					'content-type': 'application/json',
					[WHO_HEADER]: who,
					...(shared ? { 'x-cv-shared': '1' } : {})
				}
			}
		);
	}) as typeof fetch;
	const inst = createInstantFetch({
		fetch: fetcher,
		now: () => now,
		origin: ORIGIN,
		onFresh: (p) => events.push(`fresh ${p}`),
		onHeld: (p) => events.push(`held ${p}`),
		onChecked: (p, changed) => events.push(`checked ${p} ${changed}`),
		kept
	});
	const visit = (path: string, mask = '001') =>
		inst.fetch(`${ORIGIN}${path}/__data.json?x-sveltekit-invalidated=${mask}`);
	return {
		inst,
		calls,
		events,
		data,
		visit,
		// Back and a tap are the same since 2026-12-10: any visit draws from the copy.
		back: (path: string | null) => path,
		tick: (ms: number) => (now += ms),
		as: (mark: string, onShared = false) => {
			who = mark;
			shared = onShared;
		},
		slowChecks: () => {
			let open = () => {};
			gate = new Promise<void>((r) => (open = r));
			return () => {
				gate = null;
				open();
			};
		}
	};
}

describe('Back and Forward show the last copy', () => {
	it('answers Back to a page people act on from its copy, holds presses, then checks it', async () => {
		const h = backHarness({ '/my/__data.json': 'home v1' });
		await h.visit('/my');
		await settle();
		h.data['/my/__data.json'] = 'home v2';
		h.back('/my');
		const shown = await (await h.visit('/my')).text();
		expect(shown).toContain('home v1'); // at once, from memory
		expect(h.events[0]).toBe('held /my');
		await settle();
		await settle();
		expect(h.calls.at(-1)).toMatchObject({ fresh: true });
		expect(h.events).toEqual(['held /my', 'fresh /my', 'checked /my true']);
	});

	it('lets go of the hold without a reload when nothing changed', async () => {
		const h = backHarness({ '/my/__data.json': 'same' });
		await h.visit('/my');
		await settle();
		h.back('/my');
		await h.visit('/my');
		await settle();
		await settle();
		expect(h.events).toEqual(['held /my', 'checked /my false']);
	});

	it('answers a tap from the copy too, and holds a page people act on until it is checked', async () => {
		const h = backHarness({ '/my/details/__data.json': 'v1', '/my/schedule/__data.json': 'r1' });
		await h.visit('/my/details');
		await h.visit('/my/schedule');
		await settle();
		h.data['/my/details/__data.json'] = 'v2';
		expect(await (await h.visit('/my/details')).text()).toContain('v1');
		// A read page (isInstantMemory) is shown from its copy with no hold.
		expect(await (await h.visit('/my/schedule')).text()).toContain('r1');
		await settle();
		await settle();
		expect(h.events).toEqual(['held /my/details', 'fresh /my/details', 'checked /my/details true']);
	});

	it('reads a copy as unchanged when only the answer time (now, loadedAt) differs', () => {
		const at = (t: string, ms: number, v = 'x') =>
			JSON.stringify({
				type: 'data',
				nodes: [{ type: 'data', data: [{ loadedAt: 1, now: 2, list: 3 }, ms, t, [4], v] }]
			});
		expect(sameData(at('2026-12-10T10:00:00.000Z', 1), at('2026-12-10T10:05:00.000Z', 2))).toBe(
			true
		);
		expect(sameData(at('a', 1, 'x'), at('a', 1, 'y'))).toBe(false);
		expect(sameData('not data', 'not data either')).toBe(false);
		expect(sameData('same', 'same')).toBe(true);
	});

	it('cuts a whole-page copy down to the pattern Back asks for', async () => {
		const h = backHarness({ '/my/__data.json': 'home' });
		await h.inst.seed('/my');
		expect(h.calls).toEqual([{ url: '/my/__data.json', fresh: false }]);
		h.back('/my');
		const body = JSON.parse(await (await h.visit('/my', '001')).text());
		expect(body.nodes).toEqual([{ type: 'skip' }, { type: 'skip' }, node('home')]);
	});

	it('lets a press through at once, but a write waits for the check behind the copy', async () => {
		const h = backHarness({ '/my/__data.json': 'home' });
		await h.visit('/my');
		await settle();
		const release = h.slowChecks();
		await h.visit('/my'); // drawn from the copy; its check is still out
		let sent = false;
		const write = h.inst.fetch(`${ORIGIN}/my/here`, { method: 'POST' }).then(() => (sent = true));
		await settle();
		expect(sent).toBe(false);
		expect(h.calls.some((c) => c.url === '/my/here')).toBe(false);
		release();
		await write;
		// The check went out first, then the write.
		const order = h.calls.map((c) => c.url);
		expect(order.indexOf('/my/here')).toBeGreaterThan(
			order.lastIndexOf('/my/__data.json?x-sveltekit-invalidated=001')
		);
		// With no check out, a write goes straight away.
		await h.visit('/my/schedule');
		await settle();
		let quick = false;
		await h.inst.fetch(`${ORIGIN}/my/here`, { method: 'POST' }).then(() => (quick = true));
		expect(quick).toBe(true);
	});

	it('keeps the wide copy a workspace crossing needs when a narrow visit comes after it', async () => {
		const h = backHarness({ '/my/__data.json': 'home' });
		await h.visit('/my', '011'); // a crossing from the leaders' area (or its warm-up)
		await settle();
		await h.visit('/my', '001'); // a visit from inside the team area
		await settle();
		const calls = h.calls.length;
		const body = JSON.parse(await (await h.visit('/my', '011')).text());
		expect(body.nodes).toEqual([{ type: 'skip' }, node('frame'), node('home')]);
		await settle();
		// Answered from memory; the only request is the check behind it.
		expect(h.calls.slice(calls)).toEqual([
			{ url: '/my/__data.json?x-sveltekit-invalidated=011', fresh: true }
		]);
	});

	it('keeps no copy of a live run, quiz, exam or the record form, and none after a write', async () => {
		const h = backHarness({});
		for (const p of [
			'/my/live',
			'/my/learn/c/x/quiz',
			'/my/learn/c/x/exam',
			'/wiki/library/record'
		])
			await h.visit(p);
		await settle();
		expect(h.inst.backSize()).toBe(0);
		await h.visit('/my');
		await settle();
		expect(h.inst.backSize()).toBe(1);
		// The sidebar clock's HEAD (and any OPTIONS) is not a write: the copies stay.
		await h.inst.fetch(`${ORIGIN}/robots.txt`, { method: 'HEAD' });
		await h.inst.fetch(`${ORIGIN}/my/here`, { method: 'OPTIONS' });
		expect(h.inst.backSize()).toBe(1);
		await h.inst.fetch(`${ORIGIN}/my/here`, { method: 'POST' });
		expect(h.inst.backSize()).toBe(0);
	});

	it('loads fresh when the copy is ten minutes old', async () => {
		const h = backHarness({ '/my/__data.json': 'v1' });
		await h.visit('/my');
		await settle();
		h.data['/my/__data.json'] = 'v2';
		h.tick(10 * 60_000);
		h.back('/my');
		expect(await (await h.visit('/my')).text()).toContain('v2');
		expect(h.events).toEqual([]);
	});

	it('narrows only when the copy holds every node asked for', () => {
		const full = dataBody(node('a'), node('b'), node('c'));
		expect(narrowData(full, '', '011')).toBe(dataBody({ type: 'skip' }, node('b'), node('c')));
		const pageOnly = dataBody({ type: 'skip' }, { type: 'skip' }, node('c'));
		expect(narrowData(pageOnly, '001', '011')).toBeNull();
		expect(narrowData(pageOnly, '001', '001')).toBe(pageOnly);
		expect(narrowData('{"type":"redirect"}', '', '001')).toBeNull();
		expect(narrowData(full, '', '01')).toBeNull();
	});
});

/** An in-memory stand-in for the IndexedDB store (instant-store.ts). */
function memoryStore(initial: KeptCopy[] = []) {
	const rows = new Map(initial.map((c) => [c.key, c]));
	let wipes = 0;
	const store: CopyStore = {
		load: async () => [...rows.values()],
		save: (c) => void rows.set(c.key, c),
		wipe: () => {
			wipes++;
			rows.clear();
		}
	};
	return { store, rows, wipes: () => wipes };
}

describe('copies that survive closing the app (2026-12-11)', () => {
	it('keeps each page copy with its owner mark', async () => {
		const m = memoryStore();
		const h = backHarness({ '/my/__data.json': 'home' }, m.store);
		await h.visit('/my');
		await settle();
		const row = [...m.rows.values()][0];
		expect(row.owner).toBe('mark-a');
		expect(row.entries).toHaveLength(1);
	});

	it('uses kept copies only once a response confirms the same person', async () => {
		const m = memoryStore();
		const first = backHarness({ '/my/__data.json': 'home' }, m.store);
		await first.visit('/my');
		await settle();
		// The app is closed and opened again: a new tab, the same kept copies.
		const h = backHarness({ '/my/__data.json': 'home' }, m.store);
		h.inst.restore(await m.store.load());
		// Nothing confirmed yet: this goes to the network (and its answer confirms the person).
		await h.visit('/my/schedule');
		await settle();
		expect(h.calls).toEqual([
			{ url: '/my/schedule/__data.json?x-sveltekit-invalidated=001', fresh: false }
		]);
		// Now the kept copy of /my draws at once; the only request is the check behind it.
		await h.visit('/my');
		await settle();
		expect(h.calls.slice(1)).toEqual([
			{ url: '/my/__data.json?x-sveltekit-invalidated=001', fresh: true }
		]);
	});

	it('does not draw a kept copy before anyone is confirmed', async () => {
		const m = memoryStore();
		const first = backHarness({ '/my/__data.json': 'home' }, m.store);
		await first.visit('/my');
		await settle();
		const h = backHarness({ '/my/__data.json': 'home' }, m.store);
		h.inst.restore(await m.store.load());
		await h.visit('/my');
		expect(h.calls).toEqual([{ url: '/my/__data.json?x-sveltekit-invalidated=001', fresh: false }]);
	});

	it("never shows another person's kept copies, and wipes them", async () => {
		const m = memoryStore([
			{
				key: '/my/__data.json',
				owner: 'mark-b',
				entries: [
					{
						body: dataBody(node('root'), node('frame'), node('theirs')),
						status: 200,
						type: 'application/json',
						at: 1000,
						mask: '001'
					}
				]
			}
		]);
		const h = backHarness({ '/my/__data.json': 'mine' }, m.store);
		h.inst.restore(await m.store.load());
		await h.visit('/my/schedule'); // confirms mark-a
		await settle();
		expect(m.wipes()).toBeGreaterThan(0);
		const body = await (await h.visit('/my')).text();
		expect(body).not.toContain('theirs');
	});

	it('keeps nothing on a shared computer', async () => {
		const m = memoryStore();
		const h = backHarness({ '/my/__data.json': 'home' }, m.store);
		h.as('mark-a', true);
		await h.visit('/my');
		await settle();
		expect(m.rows.size).toBe(0);
	});

	it('a write empties the kept copies too', async () => {
		const m = memoryStore();
		const h = backHarness({ '/my/__data.json': 'home' }, m.store);
		await h.visit('/my');
		await settle();
		expect(m.rows.size).toBe(1);
		await h.inst.fetch(`${ORIGIN}/my/here`, { method: 'POST' });
		expect(m.rows.size).toBe(0);
	});

	it('trims to the newest pages and drops copies over twelve hours old', () => {
		const copy = (key: string, at: number, size = 10): KeptCopy => ({
			key,
			owner: 'a',
			entries: [{ body: 'x'.repeat(size), status: 200, type: 't', at, mask: '' }]
		});
		const now = 13 * 60 * 60_000;
		const { keep, drop } = trimKept(
			[copy('old', 0), copy('new', now - 1000), copy('mid', now - 60_000)],
			now
		);
		expect(keep.map((c) => c.key)).toEqual(['new', 'mid']);
		expect(drop).toEqual(['old']);
		const many = Array.from({ length: KEPT_MAX_PAGES + 5 }, (_, i) => copy(`p${i}`, now - i));
		expect(trimKept(many, now).keep).toHaveLength(KEPT_MAX_PAGES);
	});

	it('uses only the copies this build wrote, and drops the rest', () => {
		const c = (key: string, build?: string) => ({ key, owner: 'a', entries: [], build });
		const { mine, other } = ofBuild([c('now', '2'), c('before', '1'), c('unmarked')], '2');
		expect(mine.map((m) => m.key)).toEqual(['now']);
		expect(other).toEqual(['before', 'unmarked']);
	});
});

describe('a pushed change brings the copies up to date (2026-12-11)', () => {
	it('refetches only the copies that read what changed, never the page on screen', async () => {
		// A page whose data names the rota dependency, one that does not, and the page on screen.
		const h = backHarness({
			'/my/schedule/__data.json': 'rota:data',
			'/my/todos/__data.json': 'todo list',
			'/my/__data.json': 'rota:data'
		});
		await h.visit('/my/schedule');
		await h.visit('/my/todos');
		await h.visit('/my');
		await settle();
		const before = h.calls.length;
		const n = await h.inst.refreshCopies('rota:data', '/my/__data.json', 0);
		expect(n).toBe(1);
		expect(h.calls.slice(before)).toEqual([
			{ url: '/my/schedule/__data.json?x-sveltekit-invalidated=001', fresh: true }
		]);
	});

	it('refreshes only the pages used last, at most REFRESH_MAX', async () => {
		const pages: Record<string, string> = {};
		for (let i = 0; i < REFRESH_MAX + 4; i++) pages[`/my/p${i}/__data.json`] = 'rota:data';
		const h = backHarness(pages);
		for (let i = 0; i < REFRESH_MAX + 4; i++) {
			await h.visit(`/my/p${i}`);
			await settle();
			h.tick(1000);
		}
		await settle();
		const before = h.calls.length;
		expect(await h.inst.refreshCopies('rota:data', undefined, 0)).toBe(REFRESH_MAX);
		// The newest first: the last pages visited.
		expect(h.calls[before].url).toContain(`/my/p${REFRESH_MAX + 3}/`);
	});
});
