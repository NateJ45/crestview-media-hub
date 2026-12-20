// The leaders' shoot board moved onto the team's Shoots page (step 11). What the old page gave,
// each kind of person still gets, and only them: the leader part of /my/shoots comes with
// `shoots.manage` and is absent from the data otherwise, every leader action refuses anyone
// without it (on the new page and on the old address, which a tab left open still posts to), and
// /admin/shoots forwards with its query. Real loads and actions over the real migrations
// (node:sqlite). Placeholder names only; nothing is sent anywhere.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import { can, rolesOf, type AnyRole } from '#lib/capabilities.js';
import { keepQuery, shootsForward } from '#lib/leader-forwards.js';
import { memoryD1 } from './d1-sqlite.testutil';

const env: { DB: ReturnType<typeof memoryD1>; PUBLIC_ORIGIN: string } = {
	DB: null as never,
	PUBLIC_ORIGIN: 'https://hub.example'
};
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const mine = await import('../../routes/(team)/my/shoots/+page.server.js');
const old = await import('../../routes/(admin)/admin/shoots/+page.server.js');
const { loadLeaderShoots } = await import('./shoots-leader-route');
const { createShoot, listShoots, setShootStatus } = await import('./shoots');

const WHO: Record<string, AnyRole[]> = {
	member: rolesOf('volunteer', [], ['av:member']),
	creativeMember: rolesOf('volunteer', [], ['creative:member']),
	otherLead: rolesOf('volunteer', [], ['x:member', 'x:lead']),
	creativeLead: rolesOf('volunteer', [], ['creative:member', 'creative:lead']),
	avLeader: rolesOf('coordinator'),
	admin: rolesOf('admin'),
	pastor: rolesOf('volunteer', ['pastor']),
	staff: rolesOf('guest', ['editor'])
};
const MAY_MANAGE = ['creativeLead', 'avLeader', 'admin'];

const locals = (who: string): App.Locals => ({
	user: { id: `u-${who}`, email: 'sam@example.org', name: 'Sam Lee' },
	rota: 'Sam Lee',
	role: WHO[who].includes('guest') ? 'guest' : 'volunteer',
	roles: WHO[who],
	shared: false,
	onRota: !WHO[who].includes('guest')
});
const url = (path: string) => new URL(`https://hub.example${path}`);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (fn: any, who: string, path: string, body: Record<string, string> = {}) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(body)) f.set(k, v);
	return fn({
		url: url(path),
		locals: locals(who),
		depends: () => {},
		setHeaders: () => {},
		params: {},
		request: new Request(url(path), { method: 'POST', body: f })
	});
};
/** What came back, as a comparable word: the refusal, the redirect, or "ok" with the value. */
async function outcome(p: () => unknown): Promise<{ kind: string; value?: unknown; to?: string }> {
	try {
		return { kind: 'ok', value: await p() };
	} catch (e) {
		if (isRedirect(e)) return { kind: 'redirect', to: e.location };
		if (isHttpError(e)) return { kind: `http ${e.status}` };
		throw e;
	}
}
const refused = (o: { kind: string; value?: unknown }) =>
	o.kind !== 'ok' || (o.value as { status?: number })?.status === 403;

const SHOOT = {
	title: 'Choir night',
	date: '2099-01-05',
	start: '18:00',
	endTime: '',
	place: 'Hall',
	kind: 'photo',
	needs: '2',
	brief: 'Photo: The choir',
	situations: '',
	uploadBy: '',
	albumUrl: ''
};

beforeEach(async () => {
	env.DB = memoryD1();
	const a = await createShoot(env.DB as never, SHOOT, 'Pat');
	const b = await createShoot(env.DB as never, { ...SHOOT, title: 'Old shoot' }, 'Pat');
	if (!a.ok || !b.ok) throw new Error('seed');
	await setShootStatus(env.DB as never, b.shoot.id, 'archived', 'Pat');
});

describe('the address', () => {
	it('keeps the whole query and drops a form action key', () => {
		expect(shootsForward(url('/admin/shoots'))).toBe('/my/shoots');
		expect(shootsForward(url('/admin/shoots?new=1'))).toBe('/my/shoots?new=1');
		expect(shootsForward(url('/admin/shoots?msg=abc&new=1'))).toBe('/my/shoots?msg=abc&new=1');
		expect(shootsForward(url('/admin/shoots?/save&id=x'))).toBe('/my/shoots?id=x');
		expect(keepQuery('/to', url('/from?a=1&a=2'))).toBe('/to?a=1&a=2');
	});

	it('the old page answers 308 to the new one for a leader and refuses everyone else as before', async () => {
		for (const who of Object.keys(WHO)) {
			const o = await outcome(() => call(old.load, who, '/admin/shoots?new=1&msg=m1'));
			if (MAY_MANAGE.includes(who)) {
				expect(o, who).toEqual({ kind: 'redirect', to: '/my/shoots?new=1&msg=m1' });
			} else {
				expect(refused(o), who).toBe(true);
				if (o.kind === 'redirect') expect(o.to, who).not.toContain('/my/shoots');
			}
		}
	});
});

describe('the leader part of /my/shoots', () => {
	it('is in the data for shoots.manage and for nobody else', async () => {
		for (const who of Object.keys(WHO)) {
			const o = await outcome(() => call(mine.load, who, '/my/shoots'));
			if (!can(WHO[who], 'shoots.read')) {
				expect(refused(o), who).toBe(true);
				continue;
			}
			expect(o.kind, who).toBe('ok');
			const data = o.value as Record<string, unknown>;
			expect('leader' in data, who).toBe(MAY_MANAGE.includes(who));
			expect(data.canManage, who).toBe(MAY_MANAGE.includes(who));
			// The page keeps every field it always had.
			for (const k of ['upcoming', 'mine', 'past', 'kit', 'canClaim', 'asks', 'today'])
				expect(k in data, `${who} ${k}`).toBe(true);
		}
	});

	it('gives a leader what the old page gave: every shoot, archived too, the templates and who can be asked', async () => {
		const o = await outcome(() => call(mine.load, 'creativeLead', '/my/shoots'));
		const leader = (o.value as { leader: Awaited<ReturnType<typeof loadLeaderShoots>> }).leader;
		expect(leader.shoots.map((s) => s.title).toSorted()).toEqual(['Choir night', 'Old shoot']);
		expect(leader.templates.length).toBeGreaterThan(0);
		expect(Array.isArray(leader.askable)).toBe(true);
		expect(leader.under18).toEqual([]);
		// The same whole as the shared loader the old address used.
		expect(leader).toEqual(await loadLeaderShoots(locals('creativeLead'), url('/my/shoots')));
		// A pastor reads the board and sees no leader part (the old page refused a pastor).
		const p = await outcome(() => call(mine.load, 'pastor', '/my/shoots'));
		expect('leader' in (p.value as object)).toBe(false);
	});

	it('hands a chat message to the new shoot form the way the old page did (nothing without chat)', async () => {
		const o = await outcome(() => call(mine.load, 'creativeLead', '/my/shoots?msg=nothing'));
		expect((o.value as { leader: { prefill: string } }).leader.prefill).toBe('');
	});
});

describe('the leader actions', () => {
	const ACTIONS = {
		save: { path: '/my/shoots?/save', body: SHOOT },
		ask: { path: '/my/shoots?/ask&id=x', body: { person: 'Sam Lee' } },
		withdrawAsk: { path: '/my/shoots?/withdrawAsk', body: { ask: 'x' } },
		status: { path: '/my/shoots?/status&id=x&to=archived', body: {} }
	};
	for (const [label, page] of [
		['the Shoots page', mine],
		['the old address', old]
	] as const) {
		it(`${label}: every one refuses a person without shoots.manage`, async () => {
			for (const [name, a] of Object.entries(ACTIONS)) {
				const fn = (page.actions as Record<string, unknown>)[name];
				expect(fn, name).toBeTypeOf('function');
				for (const who of Object.keys(WHO).filter((w) => !MAY_MANAGE.includes(w))) {
					const o = await outcome(() => call(fn, who, a.path, a.body));
					expect(refused(o), `${name} ${who}`).toBe(true);
				}
			}
			// Nothing was posted, changed or archived.
			expect((await listShoots(env.DB as never)).map((s) => s.title)).toEqual(['Choir night']);
		});
	}

	it('a leader posts, edits and archives a shoot from the new page', async () => {
		const save = (mine.actions as Record<string, unknown>).save;
		const made = await outcome(() =>
			call(save, 'creativeLead', '/my/shoots?/save', { ...SHOOT, title: 'New one' })
		);
		expect(made.kind).toBe('ok');
		const id = (made.value as { saved: string }).saved;
		const edited = await outcome(() =>
			call(save, 'avLeader', `/my/shoots?/save&id=${id}`, { ...SHOOT, title: 'Renamed' })
		);
		expect((edited.value as { saved: string }).saved).toBe(id);
		const bad = await outcome(() =>
			call(save, 'admin', '/my/shoots?/save', { ...SHOOT, title: '' })
		);
		expect((bad.value as { status: number }).status).toBe(400);
		const status = (mine.actions as Record<string, unknown>).status;
		const gone = await outcome(() =>
			call(status, 'creativeLead', `/my/shoots?/status&id=${id}&to=archived`)
		);
		expect((gone.value as { changed: string }).changed).toBe('archived');
		const all = await listShoots(env.DB as never, { includeArchived: true });
		expect(all.find((s) => s.id === id)).toMatchObject({ title: 'Renamed', status: 'archived' });
	});

	it('the volunteer actions of the page are unchanged beside them', () => {
		expect(Object.keys(mine.actions as object)).toEqual(
			expect.arrayContaining(['claim', 'answerAsk', 'unclaim', 'tick', 'uploaded'])
		);
	});
});
