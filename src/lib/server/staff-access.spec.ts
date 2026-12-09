// Sign-in for people off the rota (church staff, editors), Setup C10 coordinators whatever
// their Roster status, the Roles screen that adds them, and the read-only church overview.
// Real Better Auth and the real migrations over node:sqlite; placeholder people only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { listPeople } from './db';
import { seedRota } from './rota-seed.testutil';
import { buildAuth, type Auth } from './auth';
import { resolveViewer } from './viewer';
import { accessFor, can, landingFor, type AnyRole, type Capability } from './access';
import { accessByEmail } from './sign-in-access';
import { grantRole, listGrants, revokeGrant } from './role-grants';
import { addPerson, rolesScreen } from './roles-screen';
import { requireCan, requireRole } from './guards';
import { staffData } from './staff-data';

const ORIGIN = 'https://hub.example';
const ADMINS = 'boss@example.org';
const PASTOR = 'pastor.kim@example.org';

let db: ReturnType<typeof memoryD1>;
let auth: Auth;
let sent: { email: string; url: string }[];

async function seed(edit: (s: Snapshot) => void = () => {}) {
	const s = structuredClone(fixture) as Snapshot;
	// Drew is Paused on the Roster but named in Setup C10, like a coordinator off the rota.
	s.setup.coordinators = 'Pat, Drew and Quinn';
	edit(s);
	await seedRota(db, s);
}

const ask = (email: string) =>
	auth.api.signInMagicLink({
		body: { email, callbackURL: '/welcome' },
		headers: new Headers({ origin: ORIGIN })
	});

async function signIn(email: string): Promise<Headers> {
	sent = [];
	await ask(email);
	expect(sent).toHaveLength(1);
	const res = await auth.handler(new Request(sent[0].url, { redirect: 'manual' }));
	const cookie = (res.headers.getSetCookie?.() ?? [])
		.map((c) => c.split(';')[0])
		.filter((c) => c.includes('session_token'))
		.join('; ');
	expect(cookie).not.toBe('');
	return new Headers({ cookie });
}

const viewer = (h: Headers) => resolveViewer(auth, db, h, ADMINS);

beforeEach(async () => {
	db = memoryD1();
	sent = [];
	auth = buildAuth({
		database: db.raw,
		rotaDb: db,
		secret: 'test-secret-test-secret-test-secret-0000',
		origin: ORIGIN,
		adminEmails: ADMINS,
		send: async (email, url) => {
			sent.push({ email, url });
		}
	});
	await seed();
});

describe('accessFor (the one sign-in rule)', () => {
	const base = { coordinatorsText: 'Pat and Drew', adminEmailsText: ADMINS, grants: [] };
	const pat = { rota: 'Pat', email: 'pat@example.com', status: 'On rota' };
	const drew = { rota: 'Drew', email: 'drew@example.com', status: 'Paused' };
	const sam = { rota: 'Sam', email: 'sam@example.com', status: 'Paused' };

	it('lets in On rota volunteers and Setup C10 leaders whatever their status', () => {
		expect(accessFor({ ...base, email: pat.email, person: pat })).toMatchObject({
			name: 'Pat',
			role: 'coordinator',
			onRota: true
		});
		expect(accessFor({ ...base, email: drew.email, person: drew })).toMatchObject({
			name: 'Drew',
			role: 'coordinator',
			onRota: false
		});
	});

	it('keeps out someone paused with no grant, and lets them in as a guest with one', () => {
		expect(accessFor({ ...base, email: sam.email, person: sam })).toBeNull();
		expect(accessFor({ ...base, email: sam.email, person: sam, grants: ['viewer'] })).toMatchObject(
			{ role: 'guest', roles: ['guest', 'viewer'], onRota: false }
		);
	});

	it('lets in an admin and a granted address with no Roster row; nobody else', () => {
		expect(accessFor({ ...base, email: ADMINS, person: null })).toMatchObject({
			role: 'admin',
			name: 'Boss'
		});
		expect(
			accessFor({ ...base, email: PASTOR, person: null, grants: ['viewer'], grantName: 'Kim' })
		).toEqual({ name: 'Kim', role: 'guest', roles: ['guest', 'viewer'], onRota: false });
		expect(accessFor({ ...base, email: 'stranger@example.org', person: null })).toBeNull();
		expect(accessFor({ ...base, email: '', person: null, grants: ['viewer'] })).toBeNull();
	});

	it('sends church staff to the overview, editors to the leaders area, the team to /my', () => {
		expect(landingFor({ role: 'guest', roles: ['guest', 'viewer'] })).toBe('/admin/staff');
		expect(landingFor({ role: 'guest', roles: ['guest', 'editor'] })).toBe('/admin');
		expect(landingFor({ role: 'volunteer', roles: ['volunteer', 'viewer'] })).toBe('/my');
	});
});

describe('a leader named in Setup C10 but not On rota (a staff leader such as Leslie)', () => {
	it('gets the email, signs in as leader and reaches /admin', async () => {
		const h = await signIn('drew@example.com');
		const v = await viewer(h);
		expect(v).toMatchObject({ rota: 'Drew', role: 'coordinator', onRota: false });
		expect(can(v!.roles, 'rota.read')).toBe(true);
		expect(can(v!.roles, 'admin.enter')).toBe(true);
	});

	it('is listed as Leader on the Roles screen', async () => {
		const screen = rolesScreen(await listPeople(db), 'Pat, Drew and Quinn', ADMINS, []);
		expect(screen.people.find((p) => p.rota === 'Drew')).toEqual({
			rota: 'Drew',
			sheet: 'coordinator',
			onRota: false,
			lastSignIn: null
		});
	});

	it('says exactly what to fix when a leader cannot sign in', async () => {
		await seed((s) => {
			s.people.find((p) => p.rota === 'Drew')!.email = '';
		});
		const screen = rolesScreen(await listPeople(db), 'Pat, Drew and Quinn', ADMINS, []);
		expect(screen.problems).toEqual([
			expect.stringContaining('Drew is a leader but has no email on the Roster tab'),
			expect.stringContaining('Quinn is named as a leader in Setup, but nobody')
		]);
	});
});

describe('church staff off the rota', () => {
	it('an unknown address gets the same answer and no email', async () => {
		const res = await ask(PASTOR);
		expect(res).toEqual({ status: true });
		expect(sent).toEqual([]);
	});

	it('once added on the Roles screen, signs in by link and is named as typed', async () => {
		const r = await grantRole(
			db,
			{ subject: PASTOR, kind: 'email', role: 'viewer', name: 'Kim' },
			'Sam'
		);
		expect(r.ok).toBe(true);
		const v = await viewer(await signIn('Pastor.Kim@Example.org'));
		expect(v).toMatchObject({ rota: 'Kim', role: 'guest', roles: ['guest', 'viewer'] });
		expect(v!.user.name).toBe('Kim');
	});

	it('the audit keeps the name, never the address', async () => {
		await grantRole(db, { subject: PASTOR, kind: 'email', role: 'viewer', name: 'Kim' }, 'Sam');
		const rows = db.raw.prepare(`SELECT detail FROM audit`).all() as { detail: string }[];
		expect(JSON.stringify(rows)).not.toContain(PASTOR);
		expect(JSON.stringify(rows)).toContain('Kim');
	});

	it('taking the grant away signs them out at the next request', async () => {
		const r = await grantRole(
			db,
			{ subject: PASTOR, kind: 'email', role: 'viewer', name: 'Kim' },
			'Sam'
		);
		const h = await signIn(PASTOR);
		expect(await viewer(h)).not.toBeNull();
		expect(await revokeGrant(db, r.ok ? r.grant.id : 0, 'Sam')).toBe(true);
		expect(await viewer(h)).toBeNull();
		// And cannot ask for a new email either.
		sent = [];
		await ask(PASTOR);
		expect(sent).toEqual([]);
	});

	it('a name like a Roster name never borrows that person’s grants', async () => {
		await grantRole(db, { subject: 'Sam', kind: 'rota', role: 'editor' }, 'Pat');
		await grantRole(db, { subject: PASTOR, kind: 'email', role: 'viewer', name: 'Sam' }, 'Pat');
		const who = await accessByEmail(db, PASTOR, ADMINS);
		expect(who?.roles).toEqual(['guest', 'viewer']);
	});

	it('the Roles screen lists them off the rota with their email', async () => {
		await grantRole(db, { subject: PASTOR, kind: 'email', role: 'viewer', name: 'Kim' }, 'Sam');
		const screen = rolesScreen(await listPeople(db), 'Pat', ADMINS, await listGrants(db));
		expect(screen.grants[0]).toMatchObject({
			name: 'Kim',
			email: PASTOR,
			offRota: true,
			role: 'viewer'
		});
	});
});

describe('adding someone off the rota (Roles screen action)', () => {
	const add = (name: string, email: string, role = 'viewer') =>
		addPerson(db, { name, email, role }, 'Sam');

	it('adds a pastor by name and email, then refuses the same role twice', async () => {
		expect(await add('  Kim   Lee ', PASTOR)).toEqual({
			ok: true,
			message: 'Kim Lee is now church staff and can sign in with that email address.'
		});
		expect((await listGrants(db))[0]).toMatchObject({ kind: 'email', name: 'Kim Lee' });
		expect(await add('Kim Lee', PASTOR)).toMatchObject({ ok: false, status: 409 });
	});

	it('refuses a bad email, a missing name, an unknown role and a Roster name', async () => {
		expect(await add('Kim', 'not-an-email')).toMatchObject({ ok: false, status: 400 });
		expect(await add('', PASTOR)).toMatchObject({ ok: false, status: 400 });
		expect(await add('Kim', PASTOR, 'admin')).toMatchObject({ ok: false, status: 400 });
		expect(await add('sam', PASTOR)).toMatchObject({
			ok: false,
			message: expect.stringContaining('Someone on the Roster is called sam')
		});
		expect(await listGrants(db)).toEqual([]);
	});

	it('gives the role to the Roster row when the address is already on the Roster', async () => {
		const r = await add('Drew Smith', 'drew@example.com', 'editor');
		expect(r).toMatchObject({
			ok: true,
			message: expect.stringContaining('Drew is now an editor')
		});
		expect((await listGrants(db))[0]).toMatchObject({ kind: 'rota', subject: 'drew', name: null });
	});
});

describe('what church staff may do', () => {
	const staff: AnyRole[] = ['guest', 'viewer'];
	const url = new URL('https://hub.example/admin/schedule');
	const locals: App.Locals = {
		user: { id: 'u9', email: PASTOR, name: 'Kim' },
		rota: 'Kim',
		role: 'guest',
		roles: staff,
		shared: false,
		onRota: false
	};

	it('can never edit anything or read contact details', () => {
		const never: Capability[] = [
			'team.enter',
			'rota.read',
			'rota.edit',
			'roster.edit',
			'setup.edit',
			'enquiries.read',
			'guides.edit',
			'guides.publish',
			'checklists.edit',
			'pages.edit',
			'pages.publish',
			'pages.publish.home',
			'privacy.publish',
			'media.upload',
			'roles.manage'
		];
		for (const c of never) expect(can(staff, c), c).toBe(false);
		for (const c of ['staff.overview', 'report.read', 'guides.read', 'admin.enter'] as const) {
			expect(can(staff, c), c).toBe(true);
		}
	});

	it('gets a 403 on rota pages and is sent to the overview from /my', () => {
		try {
			requireCan(locals, 'rota.read', url);
			expect.unreachable();
		} catch (e) {
			expect(isHttpError(e) && e.status).toBe(403);
		}
		try {
			requireRole(locals, 'volunteer', new URL('https://hub.example/my'));
			expect.unreachable();
		} catch (e) {
			expect(isRedirect(e) && e.location).toBe('/admin/staff');
		}
		expect(requireCan(locals, 'staff.overview', url).rota).toBe('Kim');
	});
});

describe('church overview data', () => {
	it('shows this Sunday, the gaps, training and counts, with no contact details', async () => {
		db.raw
			.prepare(
				`INSERT INTO enquiries (created_at, name, contact, job, ip_hash) VALUES (?, ?, ?, ?, ?)`
			)
			.run('2026-11-20T10:00:00.000Z', 'Visitor Vee', 'vee@example.net', 'sound', 'h');
		const today = (fixture as Snapshot).services[0].date;
		const o = await staffData(db, today, new Date('2026-11-22T12:00:00Z'));
		expect(o.sunday.date).toBe(today);
		// 5 jobs needed on the first fixture row (camera not needed), all filled.
		expect(o.sunday.slots).toHaveLength(5);
		expect(o.sunday.open).toBe(0);
		expect(o.sunday.notYet + o.sunday.confirmed).toBe(5);
		expect(o.weeks.find((w) => w.date === '2026-11-29')).toMatchObject({
			open: 1,
			openJobs: [{ job: 'Camera', service: 'Traditional', tone: 'cam' }]
		});
		expect(o.enquiries30).toBe(1);
		// The whole team: Photo and Video beside the AV jobs once the rota copy lists them (step 8).
		expect(o.trainStats.map((t) => t.job)).toEqual([
			'Camera',
			'Sound',
			'ProPresenter',
			'Stream',
			'Photo',
			'Video'
		]);
		const json = JSON.stringify(o);
		expect(json).not.toMatch(/@/);
		expect(json).not.toContain('Visitor Vee');
		// Away dates and "can't make it" names never show: Riley is away on the first Sunday.
		expect(json).not.toContain('Riley');
	});
});
