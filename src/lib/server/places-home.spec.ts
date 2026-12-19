// Someone on none of the AV, Creative or band rotas, put on a date in a team added in the hub
// (docs/TEAMS-AS-DATA-AUDIT.md "Seating someone on no rota"): they sign in, their home shows that
// date and takes their answer, and they reach nothing a member of that team may not. Over the real
// migrations and the real sign-in rule. Made-up team `xyz`, placeholder people.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import fixture from '../../../fixtures/snapshot.json';
import type { Action, Snapshot, SlotKey } from '#lib/rota-types.js';
import { CAPABILITY_NAMES, can, rolesOf } from '#lib/capabilities.js';
import { setCatalog } from '#lib/catalog.js';
import { hubHome } from '#lib/hub-home.js';
import { hasPlacesHome } from '#lib/landing.js';
import { mainPlaces } from '#lib/main-nav.js';
import { personIn } from '#lib/slots.js';
import { setTeamFeatures } from '#lib/team-features.js';
import { setTeamNames } from '#lib/team-names.js';
import type { TeamRole } from '#lib/teams.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';

const env: Record<string, unknown> = { DB: null, PUBLIC_ORIGIN: 'https://hub.example' };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const { landingFor } = await import('./access');
const { forYou } = await import('./for-you');
const { sendPush, setPushMode, subscribe } = await import('./push');
const { b64url } = await import('./push-crypto');
const { hubCatalogAction, loadCatalog } = await import('./catalog');
const { addDays, listPeople, servicesInRange, withTeamSeats } = await import('./db');
const { guestMayOpen } = await import('./guest-pages');
const { rosterName } = await import('./own-place');
const { loadServicePage } = await import('./service-page/index');
const { ownActions } = await import('./service-page/own-actions');
const { callAction } = await import('./sheet');
const { accessByEmail } = await import('./sign-in-access');
const { refreshMirror } = await import('./sync');
const { addTeamMember } = await import('./team-members');
const { partId } = await import('./team-part');
const { teamSeatDays } = await import('./team-seats');
const { loadTeamFeatures, loadTeamNames } = await import('./teams-db');
const { createTeam, retireTeam } = await import('./teams-manage');
const home = await import('../../routes/(team)/my/+page.server.js');
const cantPage = await import('../../routes/(team)/my/cant-make-it/+page.server.js');
const layout = await import('../../routes/(team)/+layout.server.js');

const NOW = new Date('2026-12-15T15:00:00Z');
const TODAY = '2026-12-15';
const EMAIL = 'robin.off@example.org';
let db: ReturnType<typeof memoryD1>;
/** Off every rota, in Welcome, trained for Door. */
let off: string;
/** On the AV rota, with Sundays of their own. */
let av: string;
let id: string;
let slot: SlotKey;
let date: string;

const act = (a: Action) => callAction({ DB: db } as never, a);
const mirror = () => refreshMirror({ DB: db }, { force: true, who: 'test' });
const row = async () =>
	(await withTeamSeats(db, await servicesInRange(db, TODAY, addDays(TODAY, 55)))).find(
		(r) => r.id === id
	)!;

function account(uid: string, email: string, name: string) {
	db.raw
		.prepare(
			`INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt)
			 VALUES (?, ?, ?, 1, '2026-11-01', '2026-11-01')`
		)
		.run(uid, name, email);
}
/** What the hook would set for this address (resolveViewer, without the session). */
async function signIn(uid: string, email: string): Promise<App.Locals> {
	const a = (await accessByEmail(db, email, undefined))!;
	expect(a).not.toBeNull();
	return {
		user: { id: uid, email, name: a.name },
		rota: a.name,
		role: a.role,
		roles: a.roles,
		onRota: a.onRota,
		shared: false,
		actor: null,
		children: [],
		guardianOnly: false
	} as unknown as App.Locals;
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function run(fn: any, locals: App.Locals, path = '/my', body?: Record<string, string>) {
	const url = new URL(`https://hub.example${path}`);
	const request = new Request(
		url,
		body ? { method: 'POST', body: new URLSearchParams(body) } : undefined
	);
	try {
		const r = await fn({ locals, url, request, depends: () => {}, setHeaders: () => {} });
		return r?.status ? { status: r.status as number } : { status: 200, data: r };
	} catch (e) {
		if (isRedirect(e)) return { status: e.status, to: e.location };
		if (isHttpError(e)) return { status: e.status };
		throw e;
	}
}

beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['Date'], now: NOW });
	db = memoryD1();
	env.DB = db;
	await seedRota(db, structuredClone(fixture) as Snapshot);
	await createTeam(db, 'Pat', ['admin'], { key: 'xyz', name: 'Welcome' });
	await loadTeamNames(db);
	await loadTeamFeatures(db);
	const job = { team: 'xyz', name: 'Door', hue: 'cam', icon: 'mic', arriveMinutes: 15 };
	await hubCatalogAction(db, { action: 'addJob', by: 'Pat', ...job } as Action);
	const door = (await loadCatalog(db)).jobs.find((j) => j.name === 'Door')!.key;
	const people = (await listPeople(db)).filter((p) => p.full && p.status === 'On rota');
	[off, av] = people.map((p) => p.rota);
	db.raw
		.prepare(`UPDATE av_people SET status = 'Not on rota', email = ? WHERE rota = ?`)
		.run(EMAIL, off);
	db.raw.prepare(`UPDATE people SET creative_rota = 0, band_rota = 0 WHERE rota = ?`).run(off);
	await addTeamMember(db, { subject: off, kind: 'rota', team: 'xyz', level: 'member' }, 'Pat');
	db.raw
		.prepare(
			`INSERT INTO job_marks (job, name, value, changed_at, changed_by) VALUES (?, ?, 'Trained', ?, 'Pat')`
		)
		.run(door, people[0].full, NOW.toISOString());
	await mirror();
	const sunday = (await servicesInRange(db, TODAY, addDays(TODAY, 55))).find((r) => !r.special)!;
	[id, date, slot] = [sunday.id, sunday.date.slice(0, 10), `trad:${door}:1` as SlotKey];
	await act({ action: 'addSeat', by: 'Pat', id, part: 'trad', job: door });
	expect(
		await act({ action: 'setSlot', by: 'Pat', id, slot, value: off, expected: '' } as Action)
	).toMatchObject({ ok: true });
	await mirror();
	expect(personIn(await row(), slot)).toBe(off);
	account('u-off', EMAIL, 'Robin');
});
afterEach(() => {
	vi.useRealTimers();
	setCatalog(null);
	setTeamNames(null);
	setTeamFeatures(null);
});

describe('someone on no rota, put on a date in a team added in the hub', () => {
	it('is offered to the leader, with an email to sign in by', async () => {
		const got = await teamSeatDays(db, 'xyz', TODAY);
		expect(got).toMatchObject({ anyone: true, unseen: [] });
	});

	it('lands on home, which shows that date and asks for their answer', async () => {
		const me = await signIn('u-off', EMAIL);
		expect([me.role, me.onRota]).toEqual(['guest', false]);
		expect(landingFor(me as never)).toBe('/my');
		expect(hubHome(me.roles, '/my/schedule/next')).toBe('/my');
		expect(mainPlaces(me.roles)[0]).toMatchObject({ id: 'schedule', href: '/my' });
		expect((await run(layout.load, me)).status).toBe(200);
		const { data } = await run(home.load, me);
		expect(data.cards.map((c: { id: string }) => c.id)).toEqual([partId(id)]);
		expect(data.cards[0].confirmed).toBe(false);
		// Nothing of a rota's: no away dates, open places, events, cover, choir or band.
		expect(data).toMatchObject({
			awayMonth: null,
			openJobs: [],
			events: [],
			band: [],
			choir: null
		});
	});

	it('says yes, takes it back, and hands it back to the team from home', async () => {
		const me = await signIn('u-off', EMAIL);
		const card = async () => (await run(home.load, me)).data.cards[0];
		expect((await run(home.actions.confirm, me, '/my', { id: partId(id) })).status).toBe(200);
		expect((await card()).confirmed).toBe(true);
		expect((await run(home.actions.unconfirm, me, '/my', { id: partId(id) })).status).toBe(200);
		expect((await card()).confirmed).toBe(false);
		const form = { id: partId(id), note: 'Away that weekend' };
		expect((await run(cantPage.actions.default, me, '/my/cant-make-it', form)).status).toBe(200);
		await mirror();
		expect(personIn(await row(), slot)).toBe('');
		expect(await card()).toBeUndefined();
	});

	it('sees and answers their own part on the date’s page', async () => {
		const me = await signIn('u-off', EMAIL);
		const part = async () => {
			const viewer = { roles: me.roles, rota: me.rota!, person: 'guest:u-off', acting: false };
			return (await (
				await loadServicePage(db, viewer, date, TODAY)
			).yours)!;
		};
		expect((await part()).rota.map((r) => r.id)).toEqual([partId(id)]);
		const at = `/my/schedule/${date}`;
		expect((await run(ownActions.confirmRota, me, at, { id: partId(id) })).status).toBe(200);
		expect((await part()).rota[0].confirmed).toBe(true);
		expect((await run(ownActions.cantRota, me, at, { id: partId(id) })).status).toBe(200);
		await mirror();
		expect(personIn(await row(), slot)).toBe('');
	});
});

/** The notification centre's viewer for these locals (notice-viewer.ts). */
const notices = async (me: App.Locals, key: string, at = NOW) =>
	(
		await forYou(db, {
			rota: me.rota ?? '',
			key,
			roles: me.roles,
			today: at.toISOString().slice(0, 10),
			now: at.toISOString()
		})
	).items;
/** Their notices about a place in a team added in the hub. */
const places = async (me: App.Locals, key: string, at = NOW) =>
	(await notices(me, key, at)).filter((i) => i.key.startsWith('place:'));
const put = async (value: string, expected: string) => {
	const a = { action: 'setSlot', by: 'Pat', id, slot, value, expected } as Action;
	expect(await act(a)).toMatchObject({ ok: true });
	await mirror();
};

describe('being told about it', () => {
	it('For you asks in the week before, and stops once they answer', async () => {
		const me = await signIn('u-off', EMAIL);
		const [ask, ...more] = await places(me, 'guest:u-off');
		expect(more).toEqual([]);
		expect(ask).toMatchObject({
			kind: 'confirm',
			href: '/my',
			detail: expect.stringMatching(/Door/)
		});
		expect(ask.action).toEqual({ type: 'confirm', serviceId: partId(id) });
		// The button posts to home, which takes their answer.
		expect((await run(home.actions.confirm, me, '/my', { id: partId(id) })).status).toBe(200);
		expect(await places(me, 'guest:u-off')).toEqual([]);
	});

	it('says nothing once they are taken off', async () => {
		const me = await signIn('u-off', EMAIL);
		await put('', off);
		expect(await places(me, 'guest:u-off')).toEqual([]);
	});

	it('adds nothing else to their list', async () => {
		const me = await signIn('u-off', EMAIL);
		const was = (await notices(me, 'guest:u-off')).filter((i) => !i.key.startsWith('place:'));
		await put('', off);
		expect(await notices(me, 'guest:u-off')).toEqual(was);
	});

	it('a phone gets it once, with the same words', async () => {
		const pair = async (name: 'ECDSA' | 'ECDH', use: KeyUsage[]) =>
			(await crypto.subtle.generateKey({ name, namedCurve: 'P-256' }, true, use)) as CryptoKeyPair;
		const sign = await pair('ECDSA', ['sign', 'verify']);
		const dh = await pair('ECDH', ['deriveBits']);
		const raw = async (k: CryptoKey) => b64url(await crypto.subtle.exportKey('raw', k));
		const sent: string[] = [];
		const deps = {
			db,
			env: {
				VAPID_PUBLIC_KEY: await raw(sign.publicKey),
				VAPID_PRIVATE_KEY: (await crypto.subtle.exportKey('jwk', sign.privateKey)).d!,
				PUBLIC_ORIGIN: 'https://hub.example'
			},
			now: NOW,
			// A stand-in for the push service: nothing leaves the test.
			fetcher: (async (url: string) => {
				sent.push(String(url));
				return new Response(null, { status: 201 });
			}) as unknown as typeof fetch
		};
		await setPushMode(db, 'on', '', 'Sam');
		// Their phone was already on when the leader put them on the date.
		await put('', off);
		const who = { person: 'guest:u-off', userId: 'u-off', sessionId: 's-off', userAgent: null };
		const keys = {
			p256dh: await raw(dh.publicKey),
			auth: b64url(crypto.getRandomValues(new Uint8Array(16)))
		};
		const endpoint = 'https://fcm.googleapis.com/fcm/send/robin';
		expect(await subscribe(deps, who, { endpoint, keys })).toMatchObject({ ok: true });
		await sendPush(deps);
		expect(sent).toEqual([]);
		await put(off, '');
		await sendPush(deps);
		expect(sent).toEqual([endpoint]);
		await sendPush(deps);
		expect(sent).toEqual([endpoint]);
	});

	it('a typed name that is somebody else’s is told nothing of theirs', async () => {
		const other = 'wren@example.org';
		const row = { subject: other, kind: 'email', team: 'xyz', level: 'member', name: off };
		await addTeamMember(db, row as never, 'Pat');
		account('u-wren', other, off);
		const me = { ...(await signIn('u-wren', other)), rota: off } as App.Locals;
		expect(await places(me, 'guest:u-wren')).toEqual([]);
	});

	it('nor is someone off every rota who is in no such team, or whose team is retired', async () => {
		const me = await signIn('u-off', EMAIL);
		const worship = { ...me, roles: rolesOf('guest', [], ['worship:member']) } as App.Locals;
		expect(await places(worship, 'guest:u-off')).toEqual([]);
		await retireTeam(db, 'Pat', ['admin'], 'xyz');
		await loadTeamNames(db);
		await loadTeamFeatures(db);
		expect(await places(me, 'guest:u-off')).toEqual([]);
	});
});

describe('and nothing more than a member of that team may', () => {
	it('holds exactly what their team role gives, and no rota capability', async () => {
		const me = await signIn('u-off', EMAIL);
		const member = rolesOf('guest', [], ['xyz:member' as TeamRole]);
		expect(CAPABILITY_NAMES.filter((c) => can(me.roles, c))).toEqual(
			CAPABILITY_NAMES.filter((c) => can(member, c))
		);
		for (const c of ['team.enter', 'rota.read', 'rota.edit', 'checklists.use'] as const)
			expect(can(me.roles, c), c).toBe(false);
	});

	it('opens home and not the rota’s other pages', async () => {
		const me = await signIn('u-off', EMAIL);
		expect(guestMayOpen('/my', me.roles, false)).toBe(true);
		for (const p of ['/my/availability', '/my/open-jobs', '/my/swap', '/my/events', '/my/gear'])
			expect(await run(layout.load, me, p), p).toMatchObject({ status: 303, to: '/my?shut=rota' });
	});

	it('answers no AV or Creative row, and takes or covers nothing', async () => {
		const me = await signIn('u-off', EMAIL);
		const a = home.actions;
		const was = db.raw.prepare(`SELECT * FROM assignments ORDER BY service_id, slot`).all();
		for (const name of ['confirm', 'unconfirm', 'answer', 'take', 'giveBack', 'backAfterAll'])
			expect((await run(a[name], me, '/my', { id, slot: 'tradSound' })).status, name).toBe(303);
		expect((await run(cantPage.actions.default, me, '/my', { id })).status).toBe(303);
		expect((await run(ownActions.confirmRota, me, '/my', { id })).status).toBe(303);
		expect(db.raw.prepare(`SELECT * FROM assignments ORDER BY service_id, slot`).all()).toEqual(
			was
		);
	});

	it('a typed name that is somebody else’s shows and answers nothing of theirs', async () => {
		// Off the Roster, in the same team, shown under the seated person's name.
		const other = 'wren@example.org';
		await addTeamMember(
			db,
			{ subject: other, kind: 'email', team: 'xyz', level: 'member', name: off } as never,
			'Pat'
		);
		account('u-wren', other, off);
		const me = { ...(await signIn('u-wren', other)), rota: off };
		expect(await rosterName(db, 'guest:u-wren')).toBe('');
		expect((await run(home.load, me)).data.cards).toEqual([]);
		expect((await run(home.actions.confirm, me, '/my', { id: partId(id) })).status).toBe(409);
		expect((await run(home.actions.cantPart, me, '/my', { id: partId(id) })).status).toBe(409);
		const viewer = { roles: me.roles, rota: off, person: 'guest:u-wren', acting: false };
		const page = await loadServicePage(db, viewer, date, TODAY);
		expect((await page.yours)!.rota).toEqual([]);
		expect(JSON.stringify(page.header.you)).not.toContain('Door');
		expect(personIn(await row(), slot)).toBe(off);
	});

	it('a guest in no such team, and one whose team is retired, keep the landing they had', async () => {
		const worship = rolesOf('guest', [], ['worship:member']);
		expect(hasPlacesHome(worship)).toBe(false);
		expect(guestMayOpen('/my', worship, false)).toBe(false);
		const me = await signIn('u-off', EMAIL);
		await retireTeam(db, 'Pat', ['admin'], 'xyz');
		await loadTeamNames(db);
		await loadTeamFeatures(db);
		expect(guestMayOpen('/my', me.roles, false)).toBe(false);
		expect(landingFor(me as never)).not.toBe('/my');
		expect((await run(home.load, me)).status).toBe(303);
		expect((await run(home.actions.confirm, me, '/my', { id: partId(id) })).status).toBe(303);
	});

	it('keeps the way to their other work', async () => {
		const both = rolesOf('guest', [], ['worship:member', 'xyz:member' as TeamRole]);
		expect(hubHome(both, '/my/team')).toBe('/my');
		expect(hubHome(both, '/worship-team/news')).toBe('/worship-team');
		const me = { ...(await signIn('u-off', EMAIL)), roles: both };
		expect((await run(home.load, me)).data.fresh).toMatchObject({ href: '/worship-team' });
	});

	it('someone on the AV rota keeps the full home', async () => {
		const p = (await listPeople(db)).find((x) => x.rota === av)!;
		const me = await signIn('u-av', p.email);
		expect(me.role).not.toBe('guest');
		expect((await run(home.load, me)).data.awayMonth).toMatchObject({ action: '/my?/away' });
	});
});
