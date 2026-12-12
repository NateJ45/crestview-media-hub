// A linked child signs in through their guardian's inbox (docs/REFERENCE.md "Signing in through a
// guardian"): the sign-in goes to the guardian's address with the child's first name, the session
// is the child's own (never the guardian's, never a leader), an ended link ends access, "Sign out
// everywhere" touches one child only, and a live link counts as under 18 for chat. Placeholder
// names only, real Better Auth over node:sqlite and the real migrations.
import { beforeEach, describe, expect, it } from 'vitest';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import type { getRequestEvent } from '$app/server';
import { memoryD1 } from './d1-sqlite.testutil';
import { buildAuth, type Auth } from './auth';
import { requestSignIn, verifyCode, childSignInAddress } from './signin-code';
import { LIMITS } from './signin-limits';
import {
	askForChild,
	askFromEnquiry,
	childAddress,
	childDevices,
	confirmLink,
	endLink,
	findChildLink,
	isChildAddress,
	signOutChildEverywhere
} from './guardians';
import { accessByEmail } from './sign-in-access';
import { resolveViewer } from './viewer';
import { can } from '#lib/capabilities.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { saveHubSettings } from './hub-settings';
import { accessForRoom } from './chat';
import { isMinorNow } from './minors';

const ORIGIN = 'https://hub.example';
let db: ReturnType<typeof memoryD1>;
let auth: Auth;
let sent: { email: string; url: string; code?: string; child?: string }[];
let jar: { name: string; value: string }[];

function person(rota: string, status: string, email: string, guardian = '') {
	db.raw
		.prepare(
			`INSERT INTO people (rota, full, status, email, guardian, sort) VALUES (?, ?, ?, ?, ?, 0)`
		)
		.run(rota, rota, status, email, guardian);
	db.raw
		.prepare(
			`INSERT INTO av_people (rota, full, status, email, guardian, changed_at, changed_by)
			 VALUES (?, ?, ?, ?, ?, '2026-11-01T00:00:00Z', 'test')`
		)
		.run(rota, rota, status, email, guardian);
}
const rows = (sql: string) => db.raw.prepare(sql).all() as Record<string, unknown>[];
const deps = (ip = '203.0.113.9') => ({ auth, db, ip, headers: new Headers({ origin: ORIGIN }) });

/** A live link: Pat (a team guardian) and Sam; returns the link id. */
async function link(guardian: 'rota' | 'email', child: string, email = 'outside@example.test') {
	const a =
		guardian === 'rota'
			? await askForChild(db, 'Pat Kim', { first: child.split(' ')[0], last: 'Lee' })
			: await askFromEnquiry(db, email, child.split(' ')[0]);
	if (!a.ok) throw new Error(a.message);
	const r = await confirmLink(db, a.id, child, 'Jordan Bell');
	if (!r.ok) throw new Error(r.message);
	return a.id;
}

/** Ask for the child's sign-in the way the form does, and return the code that was emailed. */
async function childSignIn(guardianEmail: string, name: string, ip?: string) {
	const email = await childSignInAddress(db, guardianEmail, name);
	const r = await requestSignIn(deps(ip), { email, next: '/my', shared: false, child: true });
	return { email, r };
}

async function signedIn(email: string) {
	const code = sent.at(-1)!.code!;
	const r = await verifyCode(deps(), { email, code, shared: false });
	expect(r.ok).toBe(true);
	const cookie = jar.filter((c) => c.name.endsWith('session_token')).at(-1)!;
	return new Headers({ origin: ORIGIN, cookie: `${cookie.name}=${cookie.value}` });
}

beforeEach(async () => {
	db = memoryD1();
	sent = [];
	jar = [];
	const fakeEvent = {
		cookies: { set: (name: string, value: string) => jar.push({ name, value }) }
	};
	auth = buildAuth({
		database: db.raw,
		rotaDb: db,
		secret: 'test-secret-test-secret-test-secret-0000',
		origin: ORIGIN,
		send: async (email, url, code, child) => {
			sent.push({ email, url, code, child });
		},
		cookiePlugin: sveltekitCookies((() => fakeEvent) as unknown as typeof getRequestEvent)
	});
	person('Pat Kim', 'On rota', 'pat@example.test');
	person('Sam Lee', 'On rota', '', 'Pat Kim');
	person('Alex Lee', 'On rota', '', 'Pat Kim');
	person('Jordan Bell', 'On rota', 'jordan@example.test');
	db.raw
		.prepare(`INSERT OR REPLACE INTO meta (key, value) VALUES ('setup', ?)`)
		.run(JSON.stringify({ coordinators: 'Jordan Bell' }));
});

describe('asking for a child sign-in', () => {
	it('sends ONE email to the guardian with the child first name, never to the synthetic address', async () => {
		const id = await link('rota', 'Sam Lee');
		const { email, r } = await childSignIn('Pat@Example.test', ' sam ');
		expect(r).toEqual({ ok: true });
		expect(email).toBe(childAddress(id));
		expect(sent).toHaveLength(1);
		expect(sent[0].email).toBe('pat@example.test');
		expect(sent[0].child).toBe('Sam');
		expect(sent[0].code).toMatch(/^\d{6}$/);
		expect(sent[0].url).toContain('/api/auth/magic-link/verify?token=');
		expect(isChildAddress(sent[0].email)).toBe(false);
	});

	it('works for a guardian who is not on the team (an address on the link)', async () => {
		await link('email', 'Sam Lee', 'outside@example.test');
		await childSignIn('outside@example.test', 'Sam');
		expect(sent).toHaveLength(1);
		expect(sent[0]).toMatchObject({ email: 'outside@example.test', child: 'Sam' });
	});

	it('sends nothing for a wrong name, a wrong address, an ended link or an ask, and the screen is the same kind of address', async () => {
		const id = await link('rota', 'Sam Lee');
		const wrongName = await childSignIn('pat@example.test', 'Riley');
		const wrongGuardian = await childSignIn('someone@example.test', 'Sam');
		expect(wrongName.r).toEqual({ ok: true });
		expect(wrongGuardian.r).toEqual({ ok: true });
		expect(isChildAddress(wrongName.email) && isChildAddress(wrongGuardian.email)).toBe(true);
		await endLink(db, id, 'Jordan Bell');
		await childSignIn('pat@example.test', 'Sam');
		expect(sent).toEqual([]);
		expect(rows(`SELECT * FROM "user"`)).toHaveLength(0);
	});

	it('never takes an address on the child domain from the plain form', async () => {
		const id = await link('rota', 'Sam Lee');
		const r = await requestSignIn(deps(), {
			email: childAddress(id),
			next: '/my',
			shared: false
		});
		expect(r).toEqual({ ok: true });
		expect(sent).toEqual([]);
	});

	it('picks the right child for a guardian with two, and refuses an ambiguous first name', async () => {
		await link('rota', 'Sam Lee');
		await link('rota', 'Alex Lee');
		expect((await findChildLink(db, 'pat@example.test', 'Alex'))?.child).toBe('Alex Lee');
		await childSignIn('pat@example.test', 'Alex');
		expect(sent.at(-1)?.child).toBe('Alex');
		person('Sam Other', 'On rota', '', 'Pat Kim');
		await link('rota', 'Sam Other');
		expect(await findChildLink(db, 'pat@example.test', 'Sam')).toBeNull();
		expect((await findChildLink(db, 'pat@example.test', 'sam lee'))?.child).toBe('Sam Lee');
	});

	it('holds a per-guardian limit across all their children', async () => {
		await link('rota', 'Sam Lee');
		await link('rota', 'Alex Lee');
		const n = LIMITS.sendPerGuardian.max;
		for (let i = 0; i < n; i++) await childSignIn('pat@example.test', i % 2 ? 'Sam' : 'Alex');
		expect(sent).toHaveLength(n);
		await childSignIn('pat@example.test', 'Sam');
		expect(sent).toHaveLength(n);
	});

	it('keeps the per-link limit', async () => {
		await link('rota', 'Sam Lee');
		for (let i = 0; i < LIMITS.sendPerEmail.max + 2; i++)
			await childSignIn('pat@example.test', 'Sam');
		expect(sent).toHaveLength(LIMITS.sendPerEmail.max);
	});
});

describe('the child session', () => {
	it('is the child alone: no leader or acting role, never the guardian', async () => {
		await link('rota', 'Sam Lee');
		const { email } = await childSignIn('pat@example.test', 'Sam');
		const h = await signedIn(email);
		const v = await resolveViewer(auth, db, h, '');
		expect(v).toMatchObject({ rota: 'Sam Lee', role: 'volunteer', actor: null, children: [] });
		expect(v?.roles).not.toContain('acting');
		expect(can(v!.roles, 'rota.read')).toBe(false);
		expect(can(v!.roles, 'guardians.manage')).toBe(false);
		expect(can(v!.roles, 'team.enter')).toBe(true);
		const user = rows(`SELECT email, name FROM "user"`)[0];
		expect(user.email).toBe(childAddress(1));
		expect(user.name).toBe('Sam Lee');
	});

	it('a guardian who is also a leader gives the child no leader power', async () => {
		db.raw
			.prepare(`INSERT OR REPLACE INTO meta (key, value) VALUES ('setup', ?)`)
			.run(JSON.stringify({ coordinators: 'Pat Kim' }));
		await link('rota', 'Sam Lee');
		const a = await accessByEmail(db, childAddress(1), '');
		expect(a).toMatchObject({ name: 'Sam Lee', role: 'volunteer' });
		expect(a?.children).toBeUndefined();
	});

	it('ends at the next request when the link is ended or the child leaves the rota', async () => {
		const id = await link('rota', 'Sam Lee');
		const { email } = await childSignIn('pat@example.test', 'Sam');
		const h = await signedIn(email);
		expect(await resolveViewer(auth, db, h, '')).not.toBeNull();
		for (const t of ['people', 'av_people'])
			db.raw.prepare(`UPDATE ${t} SET status = 'Not on rota' WHERE rota = 'Sam Lee'`).run();
		expect(await resolveViewer(auth, db, h, '')).toBeNull();
		for (const t of ['people', 'av_people'])
			db.raw.prepare(`UPDATE ${t} SET status = 'On rota' WHERE rota = 'Sam Lee'`).run();
		expect(await resolveViewer(auth, db, h, '')).not.toBeNull();
		await endLink(db, id, 'Jordan Bell');
		expect(await resolveViewer(auth, db, h, '')).toBeNull();
		expect(await accessByEmail(db, childAddress(id), '')).toBeNull();
	});

	it('cannot enrol a passkey', async () => {
		await link('rota', 'Sam Lee');
		const { email } = await childSignIn('pat@example.test', 'Sam');
		const h = await signedIn(email);
		await expect(auth.api.generatePasskeyRegistrationOptions({ headers: h })).rejects.toThrow();
	});
});

describe('Sam’s devices', () => {
	async function device(guardianEmail: string, name: string) {
		const { email } = await childSignIn(guardianEmail, name);
		return signedIn(email);
	}

	it('lists the child sessions with a rough device and the shared flag', async () => {
		await link('rota', 'Sam Lee');
		await device('pat@example.test', 'Sam');
		db.raw
			.prepare(`UPDATE "session" SET userAgent = ?`)
			.run('Mozilla/5.0 (iPhone) AppleWebKit Safari/605.1');
		const [d] = await childDevices(db, 'Sam Lee');
		expect(d).toMatchObject({ name: 'Safari on iPhone', shared: false });
		expect(Object.keys(d).sort()).toEqual(['id', 'lastSeen', 'name', 'shared', 'since']);
	});

	it('signs out ONE child everywhere, never a sibling or the guardian', async () => {
		const sam = await link('rota', 'Sam Lee');
		await link('rota', 'Alex Lee');
		const samH = await device('pat@example.test', 'Sam');
		const alexH = await device('pat@example.test', 'Alex');
		// The guardian's own session.
		await requestSignIn(deps('203.0.113.50'), {
			email: 'pat@example.test',
			next: '/my',
			shared: false
		});
		const patH = await signedIn('pat@example.test');
		expect(rows(`SELECT id FROM "session"`)).toHaveLength(3);
		const n = await signOutChildEverywhere(db, { id: sam, child: 'Sam Lee' }, 'Jordan Bell');
		expect(n).toBe(1);
		expect(await resolveViewer(auth, db, samH, '')).toBeNull();
		expect(await resolveViewer(auth, db, alexH, '')).toMatchObject({ rota: 'Alex Lee' });
		expect(await resolveViewer(auth, db, patH, '')).toMatchObject({ rota: 'Pat Kim' });
		const a = rows(`SELECT who, action, detail FROM audit WHERE action = 'guardian:signout'`);
		expect(a).toEqual([
			{ who: 'Jordan Bell', action: 'guardian:signout', detail: '{"id":1,"n":1}' }
		]);
	});
});

describe('a live link counts as under 18 for chat', () => {
	const sam = { key: 'Sam Lee', rota: 'Sam Lee', roles: ['volunteer', 'av:member'] as never[] };
	beforeEach(async () => {
		await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, teamChat: true }, 'test', 'Pat');
	});

	it('is refused like a minor with no minors record, and normal again once the link ends', async () => {
		expect(rows(`SELECT * FROM minors`)).toHaveLength(0);
		expect((await accessForRoom(db, sam, 'team:av')).ok).toBe(true);
		const id = await link('rota', 'Sam Lee');
		expect(await isMinorNow(db, 'Sam Lee')).toBe(true);
		expect(await accessForRoom(db, sam, 'team:av')).toEqual({ ok: false, reason: 'minor' });
		// Direct messages are never theirs, whatever chatMinors says.
		await saveHubSettings(
			db,
			{ ...HUB_SETTINGS_DEFAULTS, teamChat: true, chatMinors: true, chatDirect: true },
			'test',
			'Pat'
		);
		expect(await isMinorNow(db, 'Sam Lee')).toBe(true);
		await endLink(db, id, 'Jordan Bell');
		expect(await isMinorNow(db, 'Sam Lee')).toBe(false);
	});
});

describe('an outside guardian whose first child is on no rota yet (flow audit package 6)', () => {
	it('lands on the child who has a hub, and the waiting child does not lock them out', async () => {
		person('Ash Lee', 'Not on rota', '', 'outside@example.test');
		await link('email', 'Ash Lee');
		await link('email', 'Sam Lee');
		const r = await requestSignIn(deps(), {
			email: 'outside@example.test',
			next: '/my',
			shared: false
		});
		expect(r.ok).toBe(true);
		const h = await signedIn('outside@example.test');
		const v = await resolveViewer(auth, db, h, '');
		expect(v).toMatchObject({ rota: 'Sam Lee', guardianOnly: true });
		for (const t of ['people', 'av_people'])
			db.raw.prepare(`UPDATE ${t} SET status = 'Not on rota' WHERE rota = 'Sam Lee'`).run();
		const none = await resolveViewer(auth, db, h, '');
		expect(none?.rota).not.toBe('Sam Lee');
		expect(none?.rota).not.toBe('Ash Lee');
	});
});
