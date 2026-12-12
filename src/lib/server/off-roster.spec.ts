// People off the Roster (flow audit 2026-12-11, package 1): a band member keyed `guest:<sign-in id>`
// sees their seat and answers on the real band page; Settings and the profile open to them with the
// Roster-only parts hidden; anything still shut says why (`?shut=`); leader pages, another person's
// data and, for an under-18, chat stay shut. Over the real migrations (node:sqlite). Placeholder
// names only.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { can, rolesOf, type AnyRole } from '#lib/capabilities.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { hubHome } from '#lib/hub-home.js';
import { leadGroups, pageSpace } from '#lib/lead-nav.js';
import { shutWords } from '#lib/shut.js';
import type { TeamRole } from '#lib/teams.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';
import { saveHubSettings } from './hub-settings';
import { addDays, todayIso } from './db';
import { landingFor } from './access';
import { guestMayOpen } from './guest-pages';
import { requireCan } from './guards';
import {
	ensureBandServices,
	listBandServices,
	setBandMember,
	setBandSkill,
	setBandSlot
} from './band-rota';
import { accessForRoom } from './chat';
import { markMinor } from './minors';

const env: { DB: ReturnType<typeof memoryD1>; PUBLIC_ORIGIN: string; LINK_SECRET?: string } = {
	DB: null as never,
	PUBLIC_ORIGIN: 'https://hub.example'
};
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};

// After the platform global is set: these import `cloudflare:workers`, which reads it once.
const { bandWho } = await import('./band-route');
const teamLayout = await import('../../routes/(team)/+layout.server.js');
const bandPage = await import('../../routes/worship-team/band/+page.server.js');
const settingsPage = await import('../../routes/(team)/my/settings/+page.server.js');
const detailsPage = await import('../../routes/(team)/my/details/+page.server.js');
const rotaPage = await import('../../routes/(team)/my/rota/+page.server.js');

const SIGN_IN = 'u-wren';
/** Off the Roster: their display name is only what an admin typed (here, a Roster person's name). */
const guest = (team: TeamRole[], id = SIGN_IN, name = 'Pat'): App.Locals => ({
	user: { id, email: 'wren@example.org', name },
	rota: name,
	role: 'guest',
	roles: rolesOf('guest', [], team),
	shared: false,
	onRota: false
});

const url = (path: string) => new URL(`https://hub.example${path}`);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (fn: any, ev: Record<string, unknown>) =>
	fn({
		url: url('/my'),
		depends: () => {},
		setHeaders: () => {},
		request: new Request('https://hub.example/my'),
		...ev
	});

async function outcome(
	p: Promise<unknown>
): Promise<{ kind: string; to?: string; status?: number }> {
	try {
		await p;
		return { kind: 'ok' };
	} catch (e) {
		if (isRedirect(e)) return { kind: 'redirect', to: e.location };
		if (isHttpError(e)) return { kind: 'error', status: e.status };
		throw e;
	}
}

function signedIn(id: string, name: string, email: string) {
	env.DB.raw
		.prepare(
			`INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt)
			 VALUES (?, ?, ?, 1, '2026-11-01', '2026-11-01')`
		)
		.run(id, name, email);
}

beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(new Date('2026-12-11T15:00:00Z'));
	env.DB = memoryD1();
	await seedRota(env.DB, structuredClone(fixture) as Snapshot);
	signedIn(SIGN_IN, 'Wren Example', 'wren@example.org');
});
afterEach(() => vi.useRealTimers());

describe('a band member off the Roster (Worship 1)', () => {
	async function seated() {
		await saveHubSettings(env.DB, { ...HUB_SETTINGS_DEFAULTS, bandRota: true }, 'test', 'Pat');
		const today = todayIso();
		await ensureBandServices(env.DB, today, addDays(today, 40), 'Pat');
		const svc = (await listBandServices(env.DB, today, addDays(today, 40))).find(
			(s) => s.needed && s.seats.some((x) => x.positionId === 'keys')
		)!;
		const key = `guest:${SIGN_IN}`;
		await setBandMember(env.DB, { rota: key, on: true, expected: false, by: 'Lena' });
		await setBandSkill(env.DB, {
			rota: key,
			positionId: 'keys',
			level: 'plays',
			expected: null,
			by: 'Lena'
		});
		const seat = svc.seats.find((x) => x.positionId === 'keys')!.seat;
		const r = await setBandSlot(env.DB, {
			serviceKey: svc.key,
			positionId: 'keys',
			seat,
			person: key,
			expected: '',
			by: 'Lena'
		});
		expect(r.ok).toBe(true);
		return svc;
	}

	it('keys the band by the sign-in id, never the typed name (here a Roster name)', () => {
		expect(bandWho(guest(['worship:member']))).toBe(`guest:${SIGN_IN}`);
		const onRota = { ...guest([]), role: 'volunteer' as const, rota: 'Pat' };
		expect(bandWho(onRota)).toBe('Pat');
	});

	it('sees the seat on the band page and confirms it', async () => {
		const svc = await seated();
		const who = guest(['worship:member']);
		const page = await call(bandPage.load, { locals: who, url: url('/worship-team/band') });
		expect(page.onRota).toBe(true);
		expect(page.seats.map((s: { serviceKey: string }) => s.serviceKey)).toEqual([svc.key]);
		const body = new FormData();
		body.set('serviceKey', svc.key);
		body.set('on', 'yes');
		const done = await call(bandPage.actions.confirm, {
			locals: who,
			url: url('/worship-team/band'),
			request: new Request('https://hub.example/worship-team/band', { method: 'POST', body })
		});
		expect(done).toEqual({ message: 'Thanks, you are down as there.' });
		const again = await call(bandPage.load, { locals: who, url: url('/worship-team/band') });
		expect(again.seats[0].confirmed).toBe(true);
	});

	it('never sees a Roster person seated under the same name', async () => {
		await saveHubSettings(env.DB, { ...HUB_SETTINGS_DEFAULTS, bandRota: true }, 'test', 'Pat');
		const today = todayIso();
		await ensureBandServices(env.DB, today, addDays(today, 40), 'Pat');
		const svc = (await listBandServices(env.DB, today, addDays(today, 40))).find(
			(s) => s.needed && s.seats.some((x) => x.positionId === 'keys')
		)!;
		await setBandMember(env.DB, { rota: 'Pat', on: true, expected: false, by: 'Lena' });
		await setBandSkill(env.DB, {
			rota: 'Pat',
			positionId: 'keys',
			level: 'plays',
			expected: null,
			by: 'Lena'
		});
		await setBandSlot(env.DB, {
			serviceKey: svc.key,
			positionId: 'keys',
			seat: svc.seats.find((x) => x.positionId === 'keys')!.seat,
			person: 'Pat',
			expected: '',
			by: 'Lena'
		});
		const page = await call(bandPage.load, {
			locals: guest(['worship:member'], SIGN_IN, 'Pat'),
			url: url('/worship-team/band')
		});
		expect(page.seats).toEqual([]);
	});
});

describe('Settings and the profile for everyone signed in (Worship 2, Creative 1, Admin 3)', () => {
	it('Settings opens off the rota with the Roster-only parts hidden', async () => {
		for (const roles of [['creative:member'], ['worship:member']] as TeamRole[][]) {
			const who = guest(roles);
			expect(
				(await outcome(call(teamLayout.load, { locals: who, url: url('/my/settings') }))).kind
			).toBe('ok');
			const s = await call(settingsPage.load, { locals: who, url: url('/my/settings') });
			expect(s.onRota).toBe(false);
			expect(s.emails).toEqual([]);
			expect(s.setupShowing).toBe(false);
			expect(s.canNotices).toBe(true);
		}
		// Church staff and an editor too (text size and theme must always work).
		for (const grant of ['viewer', 'editor', 'pastor'] as const) {
			const who: App.Locals = { ...guest([]), roles: rolesOf('guest', [grant]) };
			expect(guestMayOpen('/my/settings', who.roles, false)).toBe(true);
			const s = await call(settingsPage.load, { locals: who, url: url('/my/settings') });
			expect(s.onRota).toBe(false);
		}
	});

	it('a band member off the Roster gets a calendar feed of their band seats only', async () => {
		env.LINK_SECRET = 'test-secret-not-real';
		await saveHubSettings(env.DB, { ...HUB_SETTINGS_DEFAULTS, bandRota: true }, 'test', 'Pat');
		const who = guest(['worship:member']);
		expect(
			(await call(settingsPage.load, { locals: who, url: url('/my/settings') })).links
		).toBeNull();
		await setBandMember(env.DB, {
			rota: `guest:${SIGN_IN}`,
			on: true,
			expected: false,
			by: 'Lena'
		});
		const s = await call(settingsPage.load, { locals: who, url: url('/my/settings') });
		expect(s.links?.https).toMatch(/^https:\/\/hub\.example\/cal\//);
		const { buildFeed } = await import('./calendar-feed');
		const ics = await buildFeed(env.DB, `guest:${SIGN_IN}`, todayIso());
		expect(ics).toContain('BEGIN:VCALENDAR');
		// Someone who was never on the band gets nothing.
		expect(await buildFeed(env.DB, 'guest:u-nobody', todayIso())).toBeNull();
		env.LINK_SECRET = undefined;
	});

	it('the profile opens for the directory, keyed by the sign-in id, with no Sundays in it', async () => {
		const who = guest(['creative:member']);
		const d = await call(detailsPage.load, { locals: who, url: url('/my/details') });
		expect(d.onRota).toBe(false);
		expect(d.profile.rota).toBe(`guest:${SIGN_IN}`);
		expect(d.away).toEqual([]);
		expect(d.wishes).toBeNull();
		// Church staff are not in the directory: no profile page, and the layout says why.
		const viewer: App.Locals = { ...guest([]), roles: rolesOf('guest', ['viewer']) };
		const r = await outcome(call(teamLayout.load, { locals: viewer, url: url('/my/details') }));
		expect(r).toMatchObject({ kind: 'redirect', to: '/admin/staff?shut=rota' });
	});
});

describe('no silent bounce, and the right home (Creative 1, Worship 11)', () => {
	it('a shut page sends the person home with one line saying why', async () => {
		const r = await outcome(
			call(teamLayout.load, { locals: guest(['creative:member']), url: url('/my/gear') })
		);
		expect(r).toEqual({ kind: 'redirect', to: '/my/learn?shut=rota' });
		expect(shutWords('rota')).toMatch(/AV rota/);
		expect(shutWords('anything-typed')).toBeNull();
		// /my is everyone's door after sign-in: no reason line there.
		const door = await outcome(
			call(teamLayout.load, { locals: guest(['creative:member']), url: url('/my') })
		);
		expect(door).toEqual({ kind: 'redirect', to: '/my/learn' });
	});

	it('the error pages and the logo go to the real home, never /my for someone off the rota', () => {
		expect(hubHome(rolesOf('guest', [], ['creative:member']), '/')).toBe('/my/learn');
		expect(hubHome(rolesOf('guest', [], ['creative:lead']), '/')).toBe('/my/social');
		expect(hubHome(rolesOf('guest', ['viewer']), '/')).toBe('/admin/staff');
		expect(hubHome(rolesOf('guest', [], ['worship:member']), '/')).toBe('/worship-team');
		expect(hubHome(rolesOf('volunteer'), '/')).toBe('/my');
	});
});

describe('the Creative leader off the rota (Creative 5)', () => {
	const lena = () => guest(['creative:lead'], 'u-lena', 'Lena');

	it('lands on the social desk, never loops on /welcome', async () => {
		expect(landingFor({ role: 'guest', roles: lena().roles })).toBe('/my/social');
		const r = await outcome(call(teamLayout.load, { locals: lena(), url: url('/my') }));
		expect(r).toEqual({ kind: 'redirect', to: '/my/social' });
		const shut = await outcome(call(teamLayout.load, { locals: lena(), url: url('/my/gear') }));
		expect(shut).toEqual({ kind: 'redirect', to: '/my/social?shut=rota' });
	});

	it('keeps the Creative frame on leader pages, and Plan Sundays opens the full rota to edit', () => {
		const roles = lena().roles;
		expect(pageSpace(roles, '/admin/shoots')).toBe('team');
		// Hub settings stay the hub frame.
		expect(pageSpace(roles, '/admin/content')).toBe('hub');
		const plan = leadGroups(roles, undefined).find((g) => g.key === 'schedule');
		expect(plan?.href).toBe('/my/rota?edit=1');
		// ...which opens for them, off the rota, with the Creative desk (never a /welcome loop).
		expect(guestMayOpen('/my/rota', roles, false)).toBe(true);
		expect(guestMayOpen('/my/rota', guest(['creative:member']).roles, false)).toBe(false);
	});

	it('opens /my/rota to the off-rota Creative leader with the Creative edit desk', async () => {
		const r = await call(rotaPage.load, { locals: lena(), url: url('/my/rota') });
		expect(r.me).toBe('guest:u-lena');
		expect(r.desk).not.toBeNull();
		const quinn = guest(['creative:member'], 'u-quinn', 'Quinn');
		// A Creative member off the rota has nothing to plan: the page refuses (the layout bounces first).
		const no = await outcome(call(rotaPage.load, { locals: quinn, url: url('/my/rota') }));
		expect(no.kind).not.toBe('ok');
	});
});

describe('what stays shut off the rota', () => {
	const PEOPLE: [string, AnyRole[]][] = [
		['Creative member', rolesOf('guest', [], ['creative:member'])],
		['Creative leader', rolesOf('guest', [], ['creative:lead'])],
		['band member', rolesOf('guest', [], ['worship:member'])],
		['worship leader', rolesOf('guest', [], ['worship:lead'])],
		['editor', rolesOf('guest', ['editor'])],
		['church staff', rolesOf('guest', ['viewer'])],
		['pastor', rolesOf('guest', ['pastor'])]
	];

	it('the AV rota, the Roster and the leaders’ people pages', () => {
		for (const [label, roles] of PEOPLE) {
			const who: App.Locals = { ...guest([]), roles };
			for (const cap of [
				'team.enter',
				'rota.edit',
				'roster.edit',
				'minors.read',
				'todos.read'
			] as const)
				if (!(label === 'pastor' && cap === 'minors.read'))
					expect(() => requireCan(who, cap, url('/admin')), `${label} ${cap}`).toThrow();
			for (const p of [
				'/my',
				// The full rota only for a leader who plans it (the Creative leader, below).
				...(roles.includes('creative:lead') ? [] : ['/my/rota']),
				'/my/gear',
				'/my/todos',
				'/my/availability',
				'/my/this-sunday'
			])
				expect(guestMayOpen(p, roles, false), `${label} ${p}`).toBe(false);
		}
	});

	it('the profile page only ever shows the person their own record', async () => {
		const a = await call(detailsPage.load, {
			locals: guest(['creative:member'], 'u-a', 'Pat'),
			url: url('/my/details')
		});
		const b = await call(detailsPage.load, {
			locals: guest(['creative:member'], 'u-b', 'Pat'),
			url: url('/my/details')
		});
		expect(a.profile.rota).toBe('guest:u-a');
		expect(b.profile.rota).toBe('guest:u-b');
	});

	it('an under-18 on the Creative team still has no chat while chatMinors is off', async () => {
		await saveHubSettings(env.DB, { ...HUB_SETTINGS_DEFAULTS, teamChat: true }, 'test', 'Pat');
		const teen = { key: 'Sam', rota: 'Sam', roles: rolesOf('volunteer', [], ['creative:member']) };
		expect(can(teen.roles, 'chat.read')).toBe(true);
		expect((await markMinor(env.DB, 'Sam', '2028-03', 'Pat')).ok).toBe(true);
		const r = await accessForRoom(env.DB, teen, 'team:creative');
		expect(r).toMatchObject({ ok: false, reason: 'minor' });
		// An adult off the rota on the Creative team gets their team room.
		const adult = {
			key: `guest:${SIGN_IN}`,
			rota: null,
			roles: rolesOf('guest', [], ['creative:member'])
		};
		expect((await accessForRoom(env.DB, adult, 'team:creative')).ok).toBe(true);
	});
});
