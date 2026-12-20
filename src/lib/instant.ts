// Which pages may be shown from an earlier copy while a fresh one loads (revisits feel
// instant), and the in-tab store that does it. Shared by the page (hooks.client.ts) and the
// service worker (sw/cache.ts); tested in instant.spec.ts. docs/REFERENCE.md "Install and push",
// docs/PERFORMANCE.md "Instant revisits, 2026-12-04".
//
// Two layers, one rule: a stale copy is only a first paint. The fresh data always follows in the
// same visit and replaces it in place (invalidateAll, no animation, so nothing jumps), and a
// copy is never shown for anything someone acts on (the live Sunday, the checklist, cover asks,
// slot edits, forms): those are simply not on the lists below.

import { KEPT_MAX_MS, type CopyStore, type KeptCopy } from './instant-store.js';

export const FRESH_HEADER = 'x-cv-fresh';
export const STALE_HEADER = 'x-cv-stale';
export const WHO_HEADER = 'x-cv-who';
/** Set on a shared computer's responses (the service worker's SHARED_HEADER): keep nothing. */
const SHARED_HEADER = 'x-cv-shared';
const DATA = '/__data.json';

/** The page a data request is for. */
export const dataPagePath = (pathname: string): string =>
	pathname.endsWith(DATA) ? pathname.slice(0, -DATA.length) || '/' : pathname;

/**
 * Pages whose copy the service worker may keep and show first, even after a reload. A subset of
 * what it already keeps for offline use (cache.ts `isSavedPath`): the guides and "Something's
 * wrong". They hold published words only: no contact details, away dates, under-18 data or
 * anything a person is asked to act on. Not My Sundays, This Sunday or the checklist.
 */
export function isInstantSaved(path: string): boolean {
	if (path === '/wiki/library/record') return false; // a form
	return path === '/wiki' || path.startsWith('/wiki/') || path === '/my/help';
}

/**
 * Pages whose last data may be shown first from the tab's own memory (gone on reload, on
 * sign-out and on a change of person, never written to disk). Read pages only. Not here, so
 * always loaded fresh: /my (cover asks), This Sunday, the order, the checklist, "I'm here",
 * cover and swaps, availability, check-in, problems, details, settings, For you, quizzes and
 * exams, the live run, and in /admin the Today queue, Schedule, Roster, Setup, People,
 * Enquiries, Faults, Shoots, Events, Training, Away, Draft and Live. Also fresh: every editor,
 * detail or form page (admin media, staff, emails, the lesson and path pages, the guide record
 * form, the detail level under a content area): only the plain lists and reports below.
 */
export function isInstantMemory(path: string): boolean {
	if (/\/(live|quiz|exam|record)(\/|$)/.test(path)) return false;
	if (isInstantSaved(path)) return true;
	// Read-only lists and reports only: a page with a form, an editor or a detail view loads
	// fresh, because a refresh behind a stale copy could re-seed fields while someone types.
	return (
		[
			'/my/news',
			'/my/schedule',
			'/my/tools',
			'/my/team/people',
			'/my/gear',
			// Read-only since they were built: the brand kit (its editor is under
			// /admin/content/brand) and the leaders' index of pages. Not the series: a leader edits them
			// there since 2026-12-19.
			'/my/brand',
			'/admin/all',
			'/my/learn',
			'/my/learn/library',
			'/my/learn/progress',
			'/my/learn/terms',
			'/worship-team/news'
		].includes(path) || /^\/admin\/(content|wiki)$/.test(path)
	);
}

/**
 * Pages worth getting ready before anyone asks (hooks.client.ts warms them in a quiet moment,
 * only where the frame shows a link to them): the frame's own read places, a subset of
 * `isInstantMemory`. Never a page whose load records the visit (Team news marks itself seen),
 * so getting a page ready never changes anything.
 */
export const WARM_PATHS: readonly string[] = [
	'/my/schedule',
	'/my/tools',
	'/my/gear',
	'/my/brand',
	'/my/learn',
	'/my/learn/library',
	'/my/learn/progress',
	'/my/help',
	'/wiki',
	'/admin/content'
];

let viewer: string | null = null;
/** The opaque mark of the person signed in, as the last answer said (null until one has). Ticks
 *  saved on the phone (forms/outbox.ts) are sent only while it matches theirs. */
export function viewerMark(): string | null {
	return viewer;
}

/** A pushed change refreshes at most this many copies (the pages used last), this far apart:
 *  more kept the network busy for half a minute on a big menu (2026-12-11, PR 771). */
export const REFRESH_MAX = 6;
export const REFRESH_GAP_MS = 1000;
const newest = (list: { at: number }[]) => Math.max(...list.map((e) => e.at));

/**
 * Writes that change nothing a kept page shows in a way that matters before its fresh data
 * lands (every copy shown is followed by a fresh read in the same visit): chat, read and seen
 * markers, reading progress, presence, push bookkeeping, search feedback, live captions. They
 * leave the tab's copies alone; every other write still drops them all.
 */
export function isQuietWrite(path: string): boolean {
	return (
		path.startsWith('/my/chat/') ||
		path.startsWith('/push/') ||
		path.startsWith('/search.json/') ||
		path.startsWith('/captions/') ||
		[
			'/my/home/mark',
			'/my/learn/mark',
			'/my/learn/reading',
			'/my/learn/xp',
			'/my/thanks/seen',
			'/my/nav/group',
			'/tours/mark',
			'/wiki/helpful.json',
			'/csp-report'
		].includes(path)
	);
}

export interface InstantEntry {
	body: string;
	status: number;
	type: string;
	at: number;
}

type BackEntry = InstantEntry & { mask: string; kept?: boolean };

export interface InstantDeps {
	fetch: typeof fetch;
	now: () => number;
	origin: string;
	/** The fresh data differs from what was shown: reload this page's data. */
	onFresh: (path: string) => void;
	/** A write dropped every copy (hooks.client.ts gets the frame's places ready again). */
	onClear?: () => void;
	/** A copy of a page people act on was answered (its check is in `checks`: writes wait). */
	onHeld?: (path: string) => void;
	/** The check behind a copy is done; `changed` means the fresh data differs (and
	 *  `onFresh` has been called for it). */
	onChecked?: (path: string, changed: boolean) => void;
	/** Where page copies outlive the tab (src/lib/instant-store.ts); none = memory only. */
	kept?: CopyStore | null;
}

/** Pages never kept for Back: a live run, a quiz or exam and the record form load fresh. */
export function keepsNoBackCopy(path: string): boolean {
	return /\/(live|quiz|exam|record)(\/|$)/.test(path);
}

const INVALIDATED = 'x-sveltekit-invalidated';

/** The page and its own query, without SvelteKit's invalidated pattern: what Back looks up. */
export function backKey(url: URL): string {
	const u = new URL(url);
	u.searchParams.delete(INVALIDATED);
	u.searchParams.sort();
	return u.pathname + u.search;
}

/**
 * A copy answered for another invalidated pattern, cut down to the one asked for: every node the
 * request does not want becomes "skip" (SvelteKit keeps what it already holds for those). Null
 * when the copy lacks a node that is wanted, or is not plain page data. `have` is the copy's own
 * pattern ('' = every node, a request with no pattern).
 */
export function narrowData(body: string, have: string, want: string): string | null {
	const cut = body.indexOf('\n');
	const head = cut === -1 ? body : body.slice(0, cut);
	const rest = cut === -1 ? '' : body.slice(cut);
	let parsed: { type?: string; nodes?: unknown[] };
	try {
		parsed = JSON.parse(head);
	} catch {
		return null;
	}
	const nodes = parsed.nodes;
	if (parsed.type !== 'data' || !Array.isArray(nodes) || nodes.length !== want.length) return null;
	const had = have || '1'.repeat(nodes.length);
	if (had.length !== want.length) return null;
	for (let i = 0; i < want.length; i++) if (want[i] === '1' && had[i] !== '1') return null;
	if (had === want) return body;
	parsed.nodes = nodes.map((n, i) => (want[i] === '1' ? n : { type: 'skip' }));
	return JSON.stringify(parsed) + rest;
}

/** How long a copy may be shown first (ten minutes since 2026-12-10, was five). */
export const TTL_MS = 10 * 60_000;
export const MAX_ENTRIES = 30;
/** Page copies kept per page, one per invalidated pattern. */
export const MASKS_PER_PAGE = 3;
export const MAX_BYTES = 1_000_000;
/** The longest a write waits for the check behind a copy before it goes anyway. */
export const WRITE_WAIT_MS = 6000;
/** After a refresh starts, reads skip the store for this long. */
export const FRESH_WINDOW_MS = 4000;

/**
 * Fields that hold the time of the answer itself (the leaders' frame's `loadedAt`, a page's
 * `now`): different on every request, so a copy would never read as unchanged. Left out when a
 * copy is checked against the fresh data (`sameData`). Keep page data otherwise stable between
 * requests: anything else that changes every time reloads the page behind every copy.
 */
const VOLATILE_KEYS = new Set(['now', 'loadedAt']);

function withoutVolatile(text: string): string | null {
	const cut = text.indexOf('\n');
	const head = cut === -1 ? text : text.slice(0, cut);
	const rest = cut === -1 ? '' : text.slice(cut);
	let parsed: { type?: string; nodes?: ({ type?: string; data?: unknown[] } | null)[] };
	try {
		parsed = JSON.parse(head);
	} catch {
		return null;
	}
	if (parsed.type !== 'data' || !Array.isArray(parsed.nodes)) return null;
	for (const n of parsed.nodes) {
		const d = n?.type === 'data' && Array.isArray(n.data) ? n.data : null;
		if (!d) continue;
		for (const o of d) {
			if (!o || typeof o !== 'object' || Array.isArray(o)) continue;
			for (const [k, v] of Object.entries(o)) {
				if (!VOLATILE_KEYS.has(k) || typeof v !== 'number' || v < 0 || v >= d.length) continue;
				if (d[v] === null || typeof d[v] !== 'object') d[v] = null;
			}
		}
	}
	return JSON.stringify(parsed) + rest;
}

/** The fresh data says the same as the copy shown, the answer's own time aside. */
export function sameData(shown: string, fresh: string): boolean {
	if (shown === fresh) return true;
	const a = withoutVolatile(shown);
	return a !== null && a === withoutVolatile(fresh);
}

/** One entry per data URL, including SvelteKit's invalidated pattern (it decides which nodes
 *  come back as "skip", so a copy is only right for the same pattern). */
export function dataKey(url: URL): string {
	const u = new URL(url);
	u.searchParams.sort();
	return u.pathname + u.search;
}

function cacheable(res: Response, body: string): boolean {
	return (
		res.ok &&
		!res.redirected &&
		!res.headers.has(STALE_HEADER) &&
		body.length <= MAX_BYTES &&
		!body.includes('"type":"redirect"') &&
		!body.includes('"type":"error"')
	);
}

/** A `fetch` that shows the tab's last copy of a read page's data at once and quietly gets the
 *  fresh one. Everything it does not recognise goes straight through. */
export function createInstantFetch(deps: InstantDeps) {
	const store = new Map<string, InstantEntry>();
	// Page copies (2026-12-10): the last data of every page this tab has loaded, kept in the tab
	// only, keyed by `backKey` with the pattern each was asked with. Any visit to the page (a
	// tap, Back or Forward, a preload) is answered from it at once and checked behind it; on a page
	// people act on, a write waits for that check to land (`checks`), so nothing is sent
	// before the page knows whether its data moved on; presses themselves are never held.
	// Several per page, one per invalidated pattern (at most MASKS_PER_PAGE, newest last): a visit
	// from inside the workspace asks for the page alone ('001'), a crossing from the other one
	// asks for its frame too ('011'), and the narrow answer must not push out the wide copy the
	// crossing needs (2026-12-10).
	const back = new Map<string, BackEntry[]>();
	let owner: string | null = null;
	// Copies kept from an earlier visit (instant-store.ts), used only once a response confirms
	// they are this person's; never written on a shared computer.
	let waiting: KeptCopy[] | null = null;
	let shared = false;
	// The page being refreshed in place, and until when its reads skip the store. Other pages'
	// copies stay usable: a press elsewhere during a refresh is still answered at once.
	// Checks still running behind a copy of a page people act on (writes wait for them).
	const checks = new Set<Promise<void>>();
	let freshPath: string | null = null;
	let freshUntil = 0;

	// Goes up with every write, as it leaves and again once it is answered. A read that set out before
	// then may hold the page as it was, and keeping it would draw that page first on the next visit (a
	// deleted service stayed on screen for seconds, 2026-12-20): `put` and `putBack` drop it.
	let era = 0;
	const wrote = () => {
		era++;
		clear();
	};
	const clear = () => {
		store.clear();
		back.clear();
		owner = null;
		waiting = null;
		deps.kept?.wipe();
	};

	function note(res: Response) {
		const who = res.headers.get(WHO_HEADER);
		if (!who) return;
		if (res.headers.get(SHARED_HEADER) === '1' && !shared) {
			shared = true;
			waiting = null;
			deps.kept?.wipe();
		}
		if (owner && who !== owner) clear();
		owner = who;
		viewer = who;
		adopt();
	}

	/** Kept copies join the tab's once the owner is known to be theirs; anyone else's are wiped. */
	function adopt() {
		if (!waiting || !owner) return;
		const who = owner;
		const mine = waiting.every((c) => c.owner === who);
		if (mine)
			for (const c of waiting)
				if (!back.has(c.key))
					back.set(
						c.key,
						c.entries.map((e) => ({ ...e, kept: true }))
					);
		if (!mine) deps.kept?.wipe();
		waiting = null;
	}

	function entry(res: Response, body: string): InstantEntry {
		return {
			body,
			status: res.status,
			type: res.headers.get('content-type') ?? 'application/json',
			at: deps.now()
		};
	}

	function put(key: string, res: Response, body: string, from: number) {
		if (from !== era || !cacheable(res, body)) return;
		store.delete(key);
		store.set(key, entry(res, body));
		while (store.size > MAX_ENTRIES) store.delete(store.keys().next().value as string);
	}

	function putBack(url: URL, res: Response, body: string, from: number) {
		if (from !== era || !cacheable(res, body) || keepsNoBackCopy(dataPagePath(url.pathname)))
			return;
		const key = backKey(url);
		const mask = url.searchParams.get(INVALIDATED) ?? '';
		const list = (back.get(key) ?? []).filter((e) => e.mask !== mask);
		list.push({ ...entry(res, body), mask });
		back.delete(key);
		back.set(key, list.slice(-MASKS_PER_PAGE));
		while (back.size > MAX_ENTRIES) back.delete(back.keys().next().value as string);
		if (owner && !shared)
			deps.kept?.save({
				key,
				owner,
				entries: (back.get(key) ?? []).map(({ body, status, type, at, mask }) => ({
					body,
					status,
					type,
					at,
					mask
				}))
			});
	}

	async function revalidate(url: URL, key: string, shown: InstantEntry, held = false) {
		const path = dataPagePath(url.pathname);
		let changed = false;
		const from = era;
		try {
			const res = await deps.fetch(url.href, { headers: { [FRESH_HEADER]: '1' } });
			note(res);
			const body = await res.clone().text();
			if (!cacheable(res, body)) {
				store.delete(key);
				back.delete(backKey(url));
				// A refusal or an error is news too: load it properly.
				changed = held;
				if (held) deps.onFresh(path);
				return;
			}
			if (isInstantMemory(path)) put(key, res, body, from);
			putBack(url, res, body, from);
			changed = !sameData(shown.body, body);
			if (changed) deps.onFresh(path);
		} catch {
			// Offline or failed: what is shown stays; the next visit asks again.
		} finally {
			if (held) deps.onChecked?.(path, changed);
		}
	}

	/** Any visit: the last copy of this page, cut to the pattern asked for. */
	function backCopy(url: URL): Response | null {
		const key = backKey(url);
		const live = (back.get(key) ?? []).filter(
			(e) => deps.now() - e.at < (e.kept ? KEPT_MAX_MS : TTL_MS)
		);
		if (live.length) back.set(key, live);
		else back.delete(key);
		// The newest copy that holds every node asked for.
		const want = url.searchParams.get(INVALIDATED) ?? '';
		let hit: (InstantEntry & { mask: string }) | null = null;
		let body: string | null = null;
		for (let i = live.length - 1; i >= 0 && body === null; i--) {
			body = narrowData(live[i].body, live[i].mask, want);
			if (body !== null) hit = live[i];
		}
		if (!hit || body === null) return null;
		const path = dataPagePath(url.pathname);
		// A read page (isInstantMemory) has nothing to press that writes: no hold needed.
		const hold = !isInstantMemory(path);
		if (hold) deps.onHeld?.(path);
		const check = revalidate(url, dataKey(url), { ...hit, body }, hold);
		// A page people act on: a write sent before this check lands waits for it (below).
		if (hold) {
			checks.add(check);
			void check.finally(() => checks.delete(check));
		}
		return new Response(body, { status: hit.status, headers: { 'content-type': hit.type } });
	}

	/** Keep a page's whole data for Back (hooks.client.ts, for the page the app opened on). */
	async function seed(path: string) {
		const url = new URL(`${path === '/' ? '' : path}/__data.json`, deps.origin);
		if (keepsNoBackCopy(path) || back.has(backKey(url))) return;
		const from = era;
		try {
			const res = await deps.fetch(url.href);
			note(res);
			putBack(url, res, await res.text(), from);
		} catch {
			// Offline: Back loads as usual.
		}
	}

	const instantFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
		const req = input instanceof Request ? input : null;
		const href = req ? req.url : String(input);
		const method = (init?.method ?? req?.method ?? 'GET').toUpperCase();
		let url: URL;
		try {
			url = new URL(href, deps.origin);
		} catch {
			return deps.fetch(input, init);
		}
		if (url.origin !== deps.origin) return deps.fetch(input, init);
		// Anything written (a form, a tick, a sign-in or out) drops every copy: the next view
		// of each page loads fresh, so a person never sees their own change missing.
		// Background marks and chat (isQuietWrite) are not such a change and leave the copies be.
		// HEAD and OPTIONS change nothing (the sidebar clock syncs with a HEAD on every page): only
		// a real write empties the copies (2026-12-10: the clock's HEAD wiped them on each visit).
		if (method === 'HEAD' || method === 'OPTIONS') return deps.fetch(input, init);
		if (method !== 'GET') {
			if (!isQuietWrite(url.pathname)) {
				// Presses are never held (2026-12-11): a write made while the copy of a page people
				// act on is still being checked waits for that check (at most WRITE_WAIT_MS; the
				// button shows it is working meanwhile), so it never leaves before the page knows
				// whether its data moved on. The server still checks every write itself.
				if (checks.size) {
					await Promise.race([
						Promise.allSettled([...checks]),
						new Promise((r) => setTimeout(r, WRITE_WAIT_MS))
					]);
				}
				const had = store.size > 0;
				wrote();
				if (had) deps.onClear?.();
				// And once more when it is answered, before anyone reads the page again.
				return deps.fetch(input, init).finally(wrote);
			}
			return deps.fetch(input, init);
		}
		// Any answer may say whose it is (the chat badge, the rail): learn it, so kept copies are
		// confirmed (or wiped) as early as possible.
		if (!url.pathname.endsWith(DATA))
			return deps.fetch(input, init).then((res) => {
				note(res);
				return res;
			});
		const from = era;
		const page = dataPagePath(url.pathname);
		const refreshing = deps.now() < freshUntil && page === freshPath;
		if (!refreshing) {
			const copy = backCopy(url);
			if (copy) return copy;
		}
		if (!isInstantMemory(page)) {
			const res = await deps.fetch(input, init);
			note(res);
			// Kept as the page's copy, read without holding back the response (it may stream).
			void res
				.clone()
				.text()
				.then((body) => putBack(url, res, body, from))
				.catch(() => {});
			return res;
		}
		const key = dataKey(url);
		const hit = store.get(key);
		const fresh = deps.now() < freshUntil && dataPagePath(url.pathname) === freshPath;
		if (hit && !fresh && deps.now() - hit.at < TTL_MS) {
			void revalidate(url, key, hit);
			return new Response(hit.body, { status: hit.status, headers: { 'content-type': hit.type } });
		}
		if (hit) store.delete(key);
		const res = await deps.fetch(
			url.href,
			fresh ? { ...init, headers: { ...(init?.headers as object), [FRESH_HEADER]: '1' } } : init
		);
		note(res);
		// Read a copy for the store without holding back the response (it may stream).
		void res
			.clone()
			.text()
			.then((body) => {
				put(key, res, body, from);
				putBack(url, res, body, from);
			})
			.catch(() => {});
		return res;
	};

	return {
		fetch: instantFetch,
		/** Reload this page's data now: reads skip the store for a moment and ask for fresh. */
		beginRefresh(path: string) {
			freshPath = path;
			freshUntil = deps.now() + FRESH_WINDOW_MS;
		},
		/** A reload of the page in place: writes sent before it lands wait for it, as for a check. */
		track(work: Promise<unknown>) {
			const p = work.then(
				() => {},
				() => {}
			);
			checks.add(p);
			void p.finally(() => checks.delete(p));
		},
		clear,
		seed,
		/** Something the pages read changed on the server (the rota room says so, 2026-12-11):
		 *  bring every copy whose data depends on `dep` up to date, quietly, one at a time, so the
		 *  next tap is current as well as fast. `skip` is the page on screen, which reloads itself. */
		async refreshCopies(dep: string, skip?: string, gapMs = REFRESH_GAP_MS) {
			const needle = JSON.stringify(dep);
			// Only the few pages used last (a phone pays for every request, and the gaps let the
			// network go quiet between them); the rest are checked as usual when they are opened.
			const targets = [...back.entries()]
				.filter(([key, list]) => key !== skip && list.some((e) => e.body.includes(needle)))
				.sort(([, a], [, b]) => newest(b) - newest(a))
				.slice(0, REFRESH_MAX)
				.map(([key, list]) => ({ key, mask: list[list.length - 1].mask }));
			for (const t of targets) {
				const url = new URL(t.key, deps.origin);
				if (t.mask) url.searchParams.set(INVALIDATED, t.mask);
				const from = era;
				try {
					const res = await deps.fetch(url.href, { headers: { [FRESH_HEADER]: '1' } });
					note(res);
					const body = await res.text();
					// Older patterns of this page are out of date too: only the fresh one stays.
					back.set(
						t.key,
						(back.get(t.key) ?? []).filter((e) => e.mask === t.mask)
					);
					if (cacheable(res, body)) putBack(url, res, body, from);
					else back.delete(t.key);
				} catch {
					// Offline: the copy stays, and the check behind the next visit corrects it.
				}
				if (gapMs) await new Promise((r) => setTimeout(r, gapMs));
			}
			return targets.length;
		},
		/** Copies kept from an earlier visit: used once a response confirms the same person. */
		restore(copies: KeptCopy[]) {
			if (!copies.length || shared) return;
			waiting = copies;
			adopt();
		},
		size: () => store.size,
		backSize: () => back.size
	};
}
