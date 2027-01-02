// What the service worker keeps and for whom, with a stand-in cache and network. The rule
// that matters most: nothing signed in is ever shown to the next person. Placeholder names.
import { beforeEach, describe, expect, it } from 'vitest';
import {
	answer,
	builtBy,
	isSavedPath,
	staleStores,
	STALE_META,
	OFFLINE_PAGE,
	OWNER_HEADER,
	PAGES,
	SHARED_HEADER,
	viewerHeaders,
	type CachesLike,
	type SwDeps
} from './cache';
import { BADGE, noteFrom, safePath, windowsFirst } from './push';

const ORIGIN = 'https://hub.example';

function fakeCaches() {
	const store = new Map<string, Map<string, { body: string; headers: [string, string][] }>>();
	const keyOf = (k: string | Request) => (typeof k === 'string' ? k : k.url);
	const caches: CachesLike = {
		async open(name) {
			const entries = store.get(name) ?? new Map();
			store.set(name, entries);
			return {
				async match(k) {
					const hit = entries.get(keyOf(k));
					return hit ? new Response(hit.body, { headers: hit.headers }) : undefined;
				},
				async put(k, res) {
					entries.set(keyOf(k), { body: await res.text(), headers: [...res.headers] });
				}
			};
		},
		async delete(name) {
			return store.delete(name);
		}
	};
	const everything = () => [...store.values()].flatMap((m) => [...m.values()].map((v) => v.body));
	return { caches, store, everything };
}

let cache: ReturnType<typeof fakeCaches>;
/** Who is signed in on the server; null = nobody; 'offline' = no network. */
let signedIn: string | null;
let online: boolean;
/** The server marks the session as a shared computer. */
let shared: boolean;

const server = async (req: Request): Promise<Response> => {
	if (!online) throw new TypeError('offline');
	const path = new URL(req.url).pathname;
	if (!signedIn) return new Response('please sign in');
	return new Response(`${path} for ${signedIn}`, {
		headers: { [OWNER_HEADER]: `mark-${signedIn}`, ...(shared ? { [SHARED_HEADER]: '1' } : {}) }
	});
};

const deps = (): SwDeps => ({
	caches: cache.caches,
	fetch: server,
	origin: ORIGIN,
	app: 'cv-app-1',
	build: new Set(['/_app/immutable/a.js'])
});

const req = (path: string, mode = 'navigate', method = 'GET') =>
	({ url: path.startsWith('http') ? path : ORIGIN + path, method, mode }) as Request;

async function visit(path: string, mode = 'navigate') {
	const a = answer(deps(), req(path, mode));
	await a.wait;
	return a.respond ? (await a.respond).text() : null;
}

beforeEach(async () => {
	cache = fakeCaches();
	signedIn = 'Sam';
	online = true;
	shared = false;
	await (
		await cache.caches.open('cv-app-1')
	).put(ORIGIN + OFFLINE_PAGE, new Response('offline page'));
});

const PAGES_SEEN = [
	'/my',
	'/my/__data.json',
	'/my/checklist',
	'/my/next-sunday',
	'/my/next-sunday/__data.json',
	'/my/gear/map',
	'/my/gear/map/__data.json',
	'/my/gear/map/mp4k2a/cables',
	'/my/gear/map/mp4k2a/cables/__data.json',
	'/my/shoots/card/photo',
	'/my/shoots/card/video/__data.json',
	'/wiki/sound-desk',
	'/search.json'
];

describe('what is saved', () => {
	it('is a short list: no directory, profile, settings, inbox, calendar or leader page', () => {
		for (const p of PAGES_SEEN) expect(isSavedPath(p)).toBe(true);
		for (const p of [
			'/my/tools',
			'/my/team/__data.json',
			'/my/details',
			'/my/settings',
			'/my/for-you',
			'/my/calendar',
			'/my/calendar.ics',
			'/my/checklist/ticks',
			// Who is on today and how to reach them: names and numbers, never kept on the phone.
			'/my/help/who',
			'/my/gear',
			'/admin/gear/map',
			'/my/gear/map/mp4k2a/cables/csv',
			'/my/learn',
			'/my/shoots',
			'/my/shoots/card/other',
			'/admin',
			'/admin/content/field-cards',
			'/admin/roster',
			'/worship-team',
			'/'
		])
			expect(isSavedPath(p)).toBe(false);
	});

	it('never keeps a page that is not on the list, signed in or not', async () => {
		await visit('/my/settings');
		await visit('/admin/roster');
		await visit('/my/team/__data.json', 'cors');
		await visit('/my/help?view=manage');
		await visit('/my/gear/map?view=manage');
		await visit('/my/help/__data.json?view=manage', 'cors');
		expect(cache.everything()).toEqual(['offline page']);
		online = false;
		expect(await visit('/admin/roster')).toBe('offline page');
		await expect(visit('/my/team/__data.json', 'cors')).rejects.toThrow();
	});

	it('answers the next Sunday from its copy when the hub itself fails', async () => {
		await visit('/my/next-sunday');
		await visit('/my');
		const down = { ...deps(), fetch: async () => new Response('error', { status: 503 }) };
		const get = async (p: string) => (await answer(down, req(p)).respond!).text();
		expect(await get('/my/next-sunday')).toBe('/my/next-sunday for Sam');
		expect(await get('/my')).toBe('error');
	});

	it('does not touch posts, other sites or files', async () => {
		expect(answer(deps(), req('/my?/confirm', 'cors', 'POST'))).toEqual({});
		expect(answer(deps(), req('https://elsewhere.example/x.js', 'cors'))).toEqual({});
		expect(answer(deps(), req('/media/abc', 'no-cors'))).toEqual({});
		expect(answer(deps(), req('/api/live', 'cors'))).toEqual({});
	});

	it('keeps a signed-in person their own saved pages for no signal', async () => {
		for (const p of PAGES_SEEN) await visit(p);
		online = false;
		for (const p of PAGES_SEEN) expect(await visit(p)).toBe(`${p} for Sam`);
		expect(await visit('/my/checklist/other?x=1')).toBe('offline page');
	});
});

describe('never across people', () => {
	async function samWasHere() {
		for (const p of PAGES_SEEN) await visit(p);
		expect(cache.everything().some((b) => b.endsWith('for Sam'))).toBe(true);
	}
	const noSam = async () => {
		expect(cache.everything().filter((b) => b.includes('Sam'))).toEqual([]);
		online = false;
		for (const p of PAGES_SEEN) {
			const body = await visit(p).catch(() => 'error');
			expect(body).not.toContain('Sam');
		}
	};

	it('empties on sign out, and the next person sees only their own', async () => {
		await samWasHere();
		signedIn = null;
		const out = answer(deps(), req('/sign-out', 'navigate', 'POST'));
		await out.wait;
		expect(cache.store.has(PAGES)).toBe(false);
		signedIn = 'Pat';
		await visit('/my');
		await noSam();
		online = false;
		expect(await visit('/my')).toBe('/my for Pat');
	});

	it('empties when the session changed without a sign-out page (a link, a cookie)', async () => {
		await samWasHere();
		signedIn = 'Pat';
		// Even a page that is never saved gives the change away.
		await visit('/my/settings');
		await noSam();
	});

	it('empties when the server says nobody is signed in', async () => {
		await samWasHere();
		signedIn = null;
		await visit('/my/__data.json', 'cors');
		await noSam();
	});

	it('the server marks a shared computer for the worker, and only then', () => {
		expect(viewerHeaders('m', true)).toEqual([
			[OWNER_HEADER, 'm'],
			[SHARED_HEADER, '1']
		]);
		expect(viewerHeaders('m', false)).toEqual([[OWNER_HEADER, 'm']]);
	});

	it('keeps nothing on a shared computer, and empties what an earlier session saved', async () => {
		await samWasHere();
		shared = true;
		for (const p of PAGES_SEEN) expect(await visit(p)).toBe(`${p} for Sam`);
		expect(cache.store.has(PAGES)).toBe(false);
		signedIn = 'Pat';
		await noSam();
	});

	it('empties on every way of signing in', async () => {
		for (const path of [
			'/sign-in/code',
			'/api/auth/magic-link/verify?token=x',
			'/api/auth/sign-in/email-otp',
			'/api/auth/passkey/verify-authentication'
		]) {
			online = true;
			signedIn = 'Sam';
			await samWasHere();
			const a = answer(deps(), req(path, 'cors', 'POST'));
			await a.wait;
			expect(cache.store.has(PAGES)).toBe(false);
		}
		// Reading the session or listing passkeys signs nobody in.
		expect(answer(deps(), req('/api/auth/get-session', 'cors'))).toEqual({});
	});
});

describe("a build's own files", () => {
	const file = '/_app/immutable/a.js';

	it('when a worker takes over, goes with the older builds and never with a newer one', () => {
		const names = ['cv-app-100', 'cv-app-200', 'cv-app-300', 'cv-team-pages', PAGES, 'cv-fonts'];
		expect(staleStores(names, 'cv-app-200')).toEqual(['cv-app-100', 'cv-team-pages']);
		expect(staleStores(names, 'cv-app-300')).toEqual(['cv-app-100', 'cv-app-200', 'cv-team-pages']);
		expect(staleStores(['cv-app-abc', 'cv-app-200'], 'cv-app-200')).toEqual(['cv-app-abc']);
	});

	it('fills again after its store was lost, so what was opened opens with no signal', async () => {
		await cache.caches.delete('cv-app-1');
		const first = await visit(file, 'cors');
		await new Promise((go) => setTimeout(go));
		online = false;
		expect(await visit(file, 'cors')).toBe(first);
	});

	it('opens the page all the same when the disk is full', async () => {
		const open = cache.caches.open;
		cache.caches.open = async (name) => ({
			...(await open(name)),
			put: async () => {
				throw new DOMException('full', 'QuotaExceededError');
			}
		});
		expect(await visit(file, 'cors')).toBe(`${file} for Sam`);
	});

	it('keeps no error in place of a file', async () => {
		const broken = { ...deps(), fetch: async () => new Response('gone', { status: 404 }) };
		expect((await answer(broken, req(file, 'cors')).respond)?.status).toBe(404);
		await new Promise((go) => setTimeout(go));
		expect(cache.everything()).not.toContain('gone');
	});
});

describe('the notification', () => {
	it('always shows something and only ever links into the hub', () => {
		expect(noteFrom(null).title).toBe('Crestview Media & Worship');
		expect(noteFrom({ title: 'T', body: 'B', url: '/my', id: 'i' }).options.data).toEqual({
			url: '/my',
			id: 'i'
		});
		for (const bad of ['https://evil.example', '//evil.example', '/\\evil', 7, undefined])
			expect(safePath(bad)).toBe('/my/for-you');
	});
});

describe('the notification, dressed', () => {
	it('wears the church mark, the one-colour badge and the send time', () => {
		const { options } = noteFrom({ title: 'T', at: 1000 });
		expect(options).toMatchObject({ icon: '/icons/icon-192.png', badge: BADGE, timestamp: 1000 });
		expect(options.renotify).toBe(true);
		expect(options.actions).toBeUndefined();
	});

	it('offers one button that only opens, and replaces quietly when told to', () => {
		const { options } = noteFrom({ title: 'T', action: 'Answer', silent: true });
		expect(options.actions).toEqual([{ action: 'open', title: 'Answer' }]);
		expect(options.renotify).toBe(false);
	});

	it('tries a window already on the page before steering another', () => {
		const open = [{ url: 'https://hub.example/my' }, { url: 'https://hub.example/my/chat' }];
		expect(windowsFirst(open, 'https://hub.example/my/chat')[0]).toBe(open[1]);
		expect(windowsFirst(open, 'https://hub.example/x')[0]).toBe(open[0]);
	});
});

describe('navigation preload', () => {
	const early = (body: string) =>
		Promise.resolve(new Response(body, { headers: { [OWNER_HEADER]: 'mark-Sam' } }));

	it('answers a page from the preloaded response, and still saves it for offline', async () => {
		const a = answer(deps(), req('/my'), early('preloaded /my'));
		expect(await (await a.respond!).text()).toBe('preloaded /my');
		online = false;
		expect(await visit('/my')).toBe('preloaded /my');
	});

	it('falls back to the network when there is no preload or it failed', async () => {
		const none = answer(deps(), req('/my'), Promise.resolve(undefined));
		expect(await (await none.respond!).text()).toBe('/my for Sam');
		const failed = answer(deps(), req('/my'), Promise.reject(new TypeError('offline')));
		expect(await (await failed.respond!).text()).toBe('/my for Sam');
	});

	it('is offline as before when both fail', async () => {
		online = false;
		const a = answer(deps(), req('/my/tools'), Promise.reject(new TypeError('offline')));
		expect(await (await a.respond!).text()).toBe('offline page');
	});

	it('is never used for page data', async () => {
		const a = answer(deps(), req('/my/__data.json', 'cors'), early('should not be used'));
		expect(await (await a.respond!).text()).toBe('/my/__data.json for Sam');
	});
});

describe('instant revisits of saved pages (stale, then fresh)', () => {
	const dataReq = (path: string, fresh = false) =>
		({
			url: ORIGIN + path,
			method: 'GET',
			mode: 'cors',
			headers: new Headers(fresh ? { 'x-cv-fresh': '1' } : {})
		}) as Request;
	const notes: string[] = [];
	const withNotify = (): SwDeps => ({
		...deps(),
		notify: async (p) => {
			notes.push(p);
		}
	});
	const go = async (path: string, fresh = false) => {
		const a = answer(withNotify(), dataReq(path, fresh));
		const res = await a.respond!;
		const out = { text: await res.text(), stale: res.headers.get('x-cv-stale') };
		await a.wait;
		return out;
	};
	beforeEach(() => {
		notes.length = 0;
	});

	it('answers a guide from its saved copy at once, marked stale, and tells the page when the fresh copy differs', async () => {
		const q = '/wiki/sound-desk/__data.json?x-sveltekit-invalidated=01';
		expect(await go(q)).toEqual({ text: '/wiki/sound-desk/__data.json for Sam', stale: null });
		signedIn = 'Sam';
		const real = server;
		// the server's copy changes: same person, new words
		const changed = async (r: Request) =>
			online ? new Response('new words', { headers: { [OWNER_HEADER]: 'mark-Sam' } }) : real(r);
		const a = answer({ ...withNotify(), fetch: changed }, dataReq(q));
		const res = await a.respond!;
		expect(res.headers.get('x-cv-stale')).toBe('1');
		expect(await res.text()).toBe('/wiki/sound-desk/__data.json for Sam');
		await a.wait;
		expect(notes).toEqual(['/wiki/sound-desk']);
		// next time the saved copy is the new one, and an identical fresh copy says nothing
		notes.length = 0;
		const b = answer({ ...withNotify(), fetch: changed }, dataReq(q));
		expect(await (await b.respond!).text()).toBe('new words');
		await b.wait;
		expect(notes).toEqual([]);
	});

	it("goes to the network (and saves) for the page's own refresh", async () => {
		const q = '/my/help/__data.json?x-sveltekit-invalidated=11';
		await go(q);
		expect((await go(q, true)).stale).toBeNull();
	});

	it('is never used for My Sundays, the service page, the checklist or a page that is not saved', async () => {
		for (const p of [
			'/my/__data.json',
			'/my/schedule/2027-03-07/__data.json',
			'/my/checklist/__data.json',
			'/my/team/__data.json'
		]) {
			await go(p);
			await go(p);
			expect((await go(p)).stale, p).toBeNull();
		}
	});

	it('shows nothing of a person after a sign out', async () => {
		const q = '/wiki/sound-desk/__data.json?x-sveltekit-invalidated=01';
		await go(q);
		await visit('/sign-out');
		online = false;
		await expect(go(q)).rejects.toThrow();
	});
});

describe('the answer does not wait for the saved copy (2026-12-10)', () => {
	/** Cache Storage whose writes hang until `release` is called, as a slow phone disk. */
	function slowCaches() {
		let release!: () => void;
		const slow = new Promise<void>((r) => (release = r));
		const caches: CachesLike = {
			async open(name) {
				const c = await cache.caches.open(name);
				return {
					match: (k) => c.match(k),
					async put(k, res) {
						await slow;
						return c.put(k, res);
					}
				};
			},
			delete: (name) => cache.caches.delete(name)
		};
		return { caches, release: () => release() };
	}

	it('gives a saved page its data while the copy is still being written, and keeps it after', async () => {
		const { caches, release } = slowCaches();
		const a = answer({ ...deps(), caches }, req('/my/__data.json', 'cors'));
		expect(await (await a.respond)!.text()).toBe('/my/__data.json for Sam');
		expect(cache.everything()).not.toContain('/my/__data.json for Sam');
		release();
		await a.wait;
		expect(cache.everything()).toContain('/my/__data.json for Sam');
	});

	it('wipes after a copy still being written, so a sign-out never leaves the last page behind', async () => {
		const { caches, release } = slowCaches();
		const d = { ...deps(), caches };
		const page = answer(d, req('/my'));
		await page.respond;
		const out = answer(d, req('/sign-out'));
		release();
		await Promise.all([page.wait, out.wait]);
		expect(cache.everything().filter((b) => b.includes('Sam'))).toEqual([]);
	});
});

describe('opening the app shows the saved screen first (2026-12-10)', () => {
	const html = (who: string, file = 'a.js') =>
		`<!doctype html><html><head><script src="./_app/immutable/${file}"></script></head><body>home for ${who}</body></html>`;
	const pageServer =
		(file = 'a.js', sharedPc = false) =>
		async () => {
			if (!online) throw new TypeError('offline');
			if (!signedIn) return new Response('please sign in');
			return new Response(html(signedIn, file), {
				headers: {
					[OWNER_HEADER]: `mark-${signedIn}`,
					...(sharedPc ? { [SHARED_HEADER]: '1' } : {})
				}
			});
		};
	const open = async (d: SwDeps, path = '/my') => {
		const a = answer(d, req(path));
		const text = await (await a.respond!).text();
		await a.wait;
		return text;
	};

	it('answers the saved copy at once, marked, and saves the fresh one behind it', async () => {
		let n = 0;
		const serve = pageServer();
		const d = {
			...deps(),
			fetch: async () => {
				n++;
				return serve();
			}
		};
		expect(await open(d)).not.toContain('cv-stale'); // first open: the network
		const second = await open(d);
		expect(second).toContain(STALE_META);
		expect(second).toContain('home for Sam');
		expect(n).toBe(2); // the network was still asked, behind the copy
	});

	it('never shows a copy from another build', async () => {
		const d = { ...deps(), fetch: pageServer('old.js') };
		await open(d);
		expect(await open(d)).not.toContain('cv-stale');
	});

	it('never shows a copy after signing out, nor on a shared computer', async () => {
		const d = { ...deps(), fetch: pageServer() };
		await open(d);
		await answer(d, req('/sign-out')).wait;
		expect(await open(d)).not.toContain('cv-stale');
		const s = { ...deps(), fetch: pageServer('a.js', true) };
		await open(s);
		expect(await open(s)).not.toContain('cv-stale');
	});

	it('shows nothing early for a page that is not saved', async () => {
		const d = { ...deps(), fetch: pageServer() };
		await open(d, '/my/tools');
		expect(await open(d, '/my/tools')).not.toContain('cv-stale');
		expect(builtBy('<p>no files</p>', new Set())).toBe(false);
	});
});
