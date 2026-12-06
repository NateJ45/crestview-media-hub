// Linked children and guardians (docs/GUARDIANS-PLAN.md): the link's lifecycle, who may act for
// whom, what acting trims, and what the Sheet is sent. Placeholder names only.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	actingFor,
	askForChild,
	askFromEnquiry,
	childAsksForQueue,
	childrenOf,
	confirmLink,
	declineAsk,
	endLink,
	keepLink,
	linksOfChild,
	listAsks,
	setActing,
	switchActing
} from './guardians';
import { clearGuardianColumn, writeGuardianColumn, addChildToRoster } from './guardian-roster';
import { accessByEmail, accessForChild } from './sign-in-access';
import { setActor } from './actor';
import { audit, personByRota } from './db';
import { actingRefusal, requireCan, requireNotActing } from './guards';
import { accessFor, isEligible } from './access';
import { ACTING_ROLE, can, type AnyRole } from '#lib/capabilities.js';
import { checkContract } from './sheet';
import { upsertSnapshot } from './db';
import type { Snapshot } from '#lib/rota-types.js';
import fixture from '../../../fixtures/snapshot.json';

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});
afterEach(() => setActor(null));

function person(rota: string, status: string, email: string, guardian = '') {
	db.raw
		.prepare(
			`INSERT INTO people (rota, full, status, email, guardian, sort) VALUES (?, ?, ?, ?, ?, 0)`
		)
		.run(rota, rota, status, email, guardian);
}
const rows = (sql: string) => db.raw.prepare(sql).all() as Record<string, unknown>[];
const url = new URL('https://hub.example/my');

describe('the link', () => {
	it('an ask is only an ask: no Roster row, no child yet', async () => {
		const r = await askForChild(db, 'Pat', { first: 'Sam', last: 'Lee', jobs: 'Sound' });
		expect(r.ok).toBe(true);
		const [ask] = await listAsks(db);
		expect(ask).toMatchObject({
			child: '',
			state: 'asked',
			guardianRota: 'Pat',
			askedName: 'Sam Lee'
		});
		expect(rows(`SELECT * FROM people`)).toHaveLength(0);
		// The same guardian and name cannot be asked twice.
		expect((await askForChild(db, 'Pat', { first: 'Sam', last: 'Lee' })).ok).toBe(false);
	});

	it('refuses names with digits or an address, and an empty one', async () => {
		expect((await askForChild(db, 'Pat', { first: 'Sam2', last: 'Lee' })).ok).toBe(false);
		expect((await askForChild(db, 'Pat', { first: 'sam@x.org', last: 'Lee' })).ok).toBe(false);
		expect((await askForChild(db, 'Pat', { first: '', last: 'Lee' })).ok).toBe(false);
	});

	it('an OK makes one live link per child and guardian pair', async () => {
		const a = await askForChild(db, 'Pat', { first: 'Sam', last: 'Lee' });
		if (!a.ok) throw new Error('ask');
		expect((await confirmLink(db, a.id, 'Sam L', 'Josh')).ok).toBe(true);
		// A second OK of the same ask changes nothing.
		expect((await confirmLink(db, a.id, 'Sam L', 'Josh')).ok).toBe(false);
		// A different ask for the same child and guardian cannot make a second live link.
		const b = await askForChild(db, 'Pat', { first: 'Sammy', last: 'Lee' });
		if (!b.ok) throw new Error('ask');
		const second = await confirmLink(db, b.id, 'Sam L', 'Josh');
		expect(second.ok).toBe(false);
		expect(await linksOfChild(db, 'Sam L')).toHaveLength(1);
		// A child may have two guardians.
		const c = await askFromEnquiry(db, 'mum@example.org', 'Sam', 'Sound');
		if (!c.ok) throw new Error('ask');
		expect((await confirmLink(db, c.id, 'Sam L', 'Josh')).ok).toBe(true);
		expect(await linksOfChild(db, 'Sam L')).toHaveLength(2);
	});

	it('ended links stay in the table, never deleted', async () => {
		const a = await askForChild(db, 'Pat', { first: 'Sam', last: 'Lee' });
		if (!a.ok) throw new Error('ask');
		await confirmLink(db, a.id, 'Sam L', 'Josh');
		const ended = await endLink(db, a.id, 'Josh');
		expect(ended.ok).toBe(true);
		expect(await childrenOf(db, { rota: 'Pat' })).toEqual([]);
		const all = rows(`SELECT state, ended_by FROM guardian_links`);
		expect(all).toEqual([{ state: 'ended', ended_by: 'Josh' }]);
		// A second end does nothing, and a declined ask is kept too.
		expect((await endLink(db, a.id, 'Josh')).ok).toBe(false);
		const b = await askForChild(db, 'Pat', { first: 'Jo', last: 'Lee' });
		if (!b.ok) throw new Error('ask');
		expect(await declineAsk(db, b.id, 'Josh')).toBe(true);
		expect(rows(`SELECT COUNT(*) AS n FROM guardian_links`)[0].n).toBe(2);
	});

	it('a guardian may end only their own link', async () => {
		const a = await askForChild(db, 'Pat', { first: 'Sam', last: 'Lee' });
		if (!a.ok) throw new Error('ask');
		await confirmLink(db, a.id, 'Sam L', 'Josh');
		expect((await endLink(db, a.id, 'Quinn', { rota: 'Quinn', email: 'q@example.org' })).ok).toBe(
			false
		);
		expect((await endLink(db, a.id, 'Pat', { rota: 'Pat', email: 'p@example.org' })).ok).toBe(true);
	});

	it('audit rows carry ids only: never a name, an address or what was typed', async () => {
		const a = await askForChild(db, 'Pat', { first: 'Sam', last: 'Lee', jobs: 'Sound' });
		const b = await askFromEnquiry(db, 'mum@example.org', 'Jo', 'Camera');
		if (!a.ok || !b.ok) throw new Error('ask');
		await confirmLink(db, a.id, 'Sam L', 'Josh');
		await declineAsk(db, b.id, 'Josh');
		await endLink(db, a.id, 'Josh');
		const details = rows(`SELECT action, detail FROM audit`).filter((r) =>
			String(r.action).startsWith('guardian:')
		);
		expect(details.length).toBeGreaterThanOrEqual(5);
		for (const d of details) {
			expect(Object.keys(JSON.parse(String(d.detail)))).toEqual(['id']);
			expect(String(d.detail)).not.toMatch(/@|Sam|Jo|Lee/);
		}
	});

	it('the audit log keeps the guardian beside the child when acting', async () => {
		await audit(db, 'Sam L', 'before');
		setActor('Pat');
		await audit(db, 'Sam L', 'while acting');
		setActor(null);
		await audit(db, 'Sam L', 'after');
		expect(rows(`SELECT action, actor FROM audit ORDER BY id`)).toEqual([
			{ action: 'before', actor: null },
			{ action: 'while acting', actor: 'Pat' },
			{ action: 'after', actor: null }
		]);
	});

	it('Needs you counts one row per open ask', async () => {
		await askForChild(db, 'Pat', { first: 'Sam', last: 'Lee' });
		await askFromEnquiry(db, 'mum@example.org', 'Jo');
		expect(await childAsksForQueue(db)).toHaveLength(2);
	});

	it('the sign-up form makes an ask only for an email address, never a phone number', async () => {
		expect((await askFromEnquiry(db, '555 0100', 'Sam')).ok).toBe(false);
		expect((await askFromEnquiry(db, 'mum@example.org', 'Sam')).ok).toBe(true);
	});
});

describe('only guardians.ts touches the table', () => {
	it('no other source file names guardian_links', () => {
		const hits: string[] = [];
		const walk = (dir: string) => {
			for (const f of readdirSync(dir)) {
				const p = join(dir, f);
				if (statSync(p).isDirectory()) walk(p);
				else if (/\.(ts|svelte)$/.test(f) && !/\.spec\.ts$/.test(f)) {
					if (readFileSync(p, 'utf8').includes('guardian_links')) hits.push(p);
				}
			}
		};
		walk(join(process.cwd(), 'src'));
		expect(hits.map((h) => h.replace(/\\/g, '/').split('/src/')[1])).toEqual([
			'lib/server/guardians.ts'
		]);
	});
});

describe('access', () => {
	const base = {
		coordinatorsText: 'Pat',
		adminEmailsText: '',
		grants: []
	};

	it('a blank email with a Guardian counts as On rota', () => {
		expect(isEligible({ status: 'On rota', email: '', guardian: 'Pat' })).toBe(true);
		expect(isEligible({ status: 'On rota', email: '', guardian: '' })).toBe(false);
		expect(isEligible({ status: 'On rota', email: '' })).toBe(false);
	});

	it('someone with nothing of their own but live links is a guardian-only sign-in', () => {
		const a = accessFor({ ...base, email: 'mum@example.org', person: null, children: ['Sam L'] });
		expect(a).toMatchObject({ guardianOnly: true, role: 'guest', roles: [], children: ['Sam L'] });
		// No links, no access: the same rule as before.
		expect(accessFor({ ...base, email: 'mum@example.org', person: null })).toBeNull();
	});

	it('a team guardian keeps their own access and gains the children list', () => {
		const a = accessFor({
			...base,
			email: 'pat@example.org',
			person: { rota: 'Pat', status: 'On rota', email: 'pat@example.org' },
			children: ['Sam L']
		});
		expect(a).toMatchObject({ role: 'coordinator', children: ['Sam L'] });
		expect(a?.guardianOnly).toBeUndefined();
	});

	it("a child's access comes from their own row and holds no leader power", () => {
		const child = { rota: 'Sam L', status: 'On rota', email: '', guardian: 'Pat' };
		const a = accessFor({
			...base,
			// Even a child named as a leader in Setup, or at an admin address, is a volunteer here.
			coordinatorsText: 'Sam L',
			adminEmailsText: 'pat@example.org',
			email: '',
			person: child,
			viaGuardian: true
		});
		expect(a).toMatchObject({ name: 'Sam L', role: 'volunteer', onRota: true });
		expect(can(a!.roles, 'rota.read')).toBe(false);
		expect(can(a!.roles, 'team.enter')).toBe(true);
		// Off the rota and off the Creative rota: nothing to look at.
		expect(
			accessFor({
				...base,
				email: '',
				person: { ...child, status: 'Not on rota' },
				viaGuardian: true
			})
		).toBeNull();
	});

	it('acting trims every capability to the rota things', () => {
		const roles: AnyRole[] = ['coordinator', ACTING_ROLE];
		// The guardian is a leader, and none of it reaches the child's hub.
		expect(can(['coordinator'], 'rota.read')).toBe(true);
		expect(can(roles, 'rota.read')).toBe(false);
		expect(can(roles, 'admin.enter')).toBe(false);
		expect(can(roles, 'guardians.manage')).toBe(false);
		expect(can(roles, 'minors.read')).toBe(false);
		// The rota things stay.
		expect(can(roles, 'team.enter')).toBe(true);
		expect(can(roles, 'swaps.use')).toBe(true);
		// Chat is off while acting.
		expect(can(['volunteer'], 'chat.read')).toBe(true);
		expect(can(['volunteer', ACTING_ROLE], 'chat.read')).toBe(false);
		expect(can(['volunteer', ACTING_ROLE], 'chat.post')).toBe(false);
	});
});

describe('refusals while acting', () => {
	const locals = (roles: AnyRole[], actor = true): App.Locals => ({
		user: { id: 'u1', email: '', name: 'Sam L' },
		rota: 'Sam L',
		role: 'volunteer',
		roles,
		shared: false,
		onRota: true,
		actor: actor ? { key: 'Pat', name: 'Pat' } : null
	});

	it('a page the child could open says so calmly', () => {
		try {
			requireCan(locals(['volunteer', ACTING_ROLE]), 'chat.read', url);
			expect.unreachable();
		} catch (e) {
			expect(isHttpError(e) && e.status).toBe(403);
			expect(isHttpError(e) && e.body.message).toBe(
				'Sam can do this when they sign in themselves: "My guardian gets my emails" on the sign-in page.'
			);
		}
		expect(actingRefusal('Sam L')).toBe(
			'Sam can do this when they sign in themselves: "My guardian gets my emails" on the sign-in page.'
		);
	});

	it('a leader page is just refused, not described as the child’s own', () => {
		try {
			requireCan(locals(['volunteer', ACTING_ROLE]), 'rota.read', url);
			expect.unreachable();
		} catch (e) {
			expect(isHttpError(e) && e.body.message).not.toMatch(/sign in themselves/);
		}
	});

	it('exams and lesson checks are refused while acting, and open otherwise', () => {
		expect(() => requireNotActing(locals(['volunteer', ACTING_ROLE]))).toThrow();
		expect(() => requireNotActing(locals(['volunteer'], false))).not.toThrow();
	});

	it('the rota things still open', () => {
		expect(requireCan(locals(['volunteer', ACTING_ROLE]), 'team.enter', url).rota).toBe('Sam L');
	});
});

describe('the switch', () => {
	function session(id: string) {
		db.raw
			.prepare(
				`INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt) VALUES ('u1','Pat','pat@example.org',1,'x','x')`
			)
			.run();
		db.raw
			.prepare(
				`INSERT INTO "session" (id, expiresAt, token, createdAt, updatedAt, userId) VALUES (?, 'x', ?, 'x', 'x', 'u1')`
			)
			.run(id, `t-${id}`);
	}

	it('only a name in the guardian’s own live children may be set', async () => {
		person('Pat', 'On rota', 'pat@example.org');
		person('Sam L', 'On rota', '', 'Pat');
		person('Jo R', 'On rota', '', 'Quinn');
		session('s1');
		const a = await askForChild(db, 'Pat', { first: 'Sam', last: 'Lee' });
		if (!a.ok) throw new Error('ask');
		await confirmLink(db, a.id, 'Sam L', 'Josh');
		// Someone else's child, a stranger and an unlinked ask are all refused, nothing written.
		expect(await switchActing(db, 's1', 'pat@example.org', 'Jo R')).toBe(false);
		expect(await switchActing(db, 's1', 'pat@example.org', 'Nobody')).toBe(false);
		expect(await actingFor(db, 's1')).toBeNull();
		// Their own child, in any case.
		expect(await switchActing(db, 's1', 'pat@example.org', 'sam l')).toBe(true);
		expect(await actingFor(db, 's1')).toBe('Sam L');
		// Back to their own hub.
		expect(await setActing(db, 's1', { rota: 'Pat' }, '')).toBe(true);
		expect(await actingFor(db, 's1')).toBeNull();
	});

	it('ending the link ends the access at once', async () => {
		person('Pat', 'On rota', 'pat@example.org');
		person('Sam L', 'On rota', '', 'Pat');
		const a = await askForChild(db, 'Pat', { first: 'Sam', last: 'Lee' });
		if (!a.ok) throw new Error('ask');
		await confirmLink(db, a.id, 'Sam L', 'Josh');
		expect((await accessByEmail(db, 'pat@example.org', undefined))?.children).toEqual(['Sam L']);
		await endLink(db, a.id, 'Josh');
		expect((await accessByEmail(db, 'pat@example.org', undefined))?.children).toBeUndefined();
	});

	it('a guardian not on the team signs in as guardian-only and lands on the child', async () => {
		person('Sam L', 'On rota', '', 'mum@example.org');
		const a = await askFromEnquiry(db, 'mum@example.org', 'Sam');
		if (!a.ok) throw new Error('ask');
		// Nothing yet: an address with only an ask has no access.
		expect(await accessByEmail(db, 'mum@example.org', undefined)).toBeNull();
		await confirmLink(db, a.id, 'Sam L', 'Josh');
		const who = await accessByEmail(db, 'mum@example.org', undefined);
		expect(who).toMatchObject({ guardianOnly: true, children: ['Sam L'], roles: [] });
		const child = await accessForChild(db, 'Sam L', undefined);
		expect(child).toMatchObject({ name: 'Sam L', role: 'volunteer', onRota: true });
		expect(can(child!.roles, 'team.enter')).toBe(true);
	});

	it('a child who has left the rota gives the guardian nothing to look at', async () => {
		person('Sam L', 'Not on rota', '', 'mum@example.org');
		expect(await accessForChild(db, 'Sam L', undefined)).toBeNull();
		expect(await accessForChild(db, 'Gone', undefined)).toBeNull();
	});
});

describe('the Roster Guardian column (contract 1.12)', () => {
	function sheet() {
		const sent: Record<string, unknown>[] = [];
		const fetcher = vi.fn(async (_u: string | URL | Request, init?: RequestInit) => {
			const body = JSON.parse(String(init?.body)) as { payload: string };
			sent.push(JSON.parse(body.payload));
			return new Response(JSON.stringify({ ok: true, version: 'v2', rota: 'Sam L' }), {
				headers: { 'content-type': 'application/json' }
			});
		}) as unknown as typeof fetch;
		return {
			sent,
			deps: { env: { SHEET_URL: 'https://script.example/exec', SHEET_SECRET: 's' }, db, fetcher }
		};
	}
	const link = { child: 'Sam L', guardianRota: '', guardianEmail: 'mum@example.org' };

	it('an OK sends setRosterField guardian with expected blank', async () => {
		person('Sam L', 'On rota', '', '');
		const { sent, deps } = sheet();
		const r = await writeGuardianColumn(deps, 'Josh', link);
		expect(r.ok).toBe(true);
		expect(sent[0]).toEqual({
			action: 'setRosterField',
			by: 'Josh',
			name: 'Sam L',
			field: 'guardian',
			value: 'mum@example.org',
			expected: ''
		});
		// The audit row names the field only: no address.
		const [row] = rows(`SELECT detail FROM audit`);
		expect(row.detail).toBe('{"field":"guardian"}');
	});

	it('a team guardian is written as their rota name', async () => {
		person('Sam L', 'On rota', '', '');
		const { sent, deps } = sheet();
		await writeGuardianColumn(deps, 'Josh', {
			child: 'Sam L',
			guardianRota: 'Pat',
			guardianEmail: ''
		});
		expect(sent[0].value).toBe('Pat');
	});

	it('a second guardian leaves the cell as it is', async () => {
		person('Sam L', 'On rota', '', 'Pat');
		const { sent, deps } = sheet();
		const r = await writeGuardianColumn(deps, 'Josh', link);
		expect(r.ok).toBe(true);
		expect(sent).toHaveLength(0);
	});

	it('adding the child sends addRosterPerson with the guardian and no email', async () => {
		const { sent, deps } = sheet();
		const r = await addChildToRoster(deps, 'Josh', 'Sam Lee', 'Pat', true);
		expect(r.ok && r.rota).toBe('Sam L');
		expect(sent[0]).toEqual({
			action: 'addRosterPerson',
			by: 'Josh',
			name: 'Sam Lee',
			guardian: 'Pat',
			status: 'On rota'
		});
		expect(sent[0]).not.toHaveProperty('email');
	});

	it('ending the link clears the cell only while it still holds that guardian', async () => {
		person('Sam L', 'On rota', '', 'mum@example.org');
		const { sent, deps } = sheet();
		const a = await askFromEnquiry(db, 'mum@example.org', 'Sam');
		if (!a.ok) throw new Error('ask');
		const ok = await confirmLink(db, a.id, 'Sam L', 'Josh');
		if (!ok.ok) throw new Error('ok');
		const ended = await endLink(db, a.id, 'Josh');
		if (!ended.ok) throw new Error('end');
		await clearGuardianColumn(deps.env, db, ended.link, 'Josh', undefined, deps.fetcher);
		expect(sent[0]).toMatchObject({ field: 'guardian', value: '', expected: 'mum@example.org' });
		// Someone changed it meanwhile: leave it alone.
		sent.length = 0;
		db.raw.prepare(`UPDATE people SET guardian = 'Quinn' WHERE rota = 'Sam L'`).run();
		await clearGuardianColumn(deps.env, db, ended.link, 'Josh', undefined, deps.fetcher);
		expect(sent).toHaveLength(0);
	});
});

describe('the snapshot (contract 1.12)', () => {
	const snap = (guardian: unknown): Snapshot =>
		({
			contract: 1,
			version: 'v1',
			services: [],
			people: [
				{
					rota: 'Sam L',
					status: 'On rota',
					email: '',
					...(guardian === undefined ? {} : { guardian })
				}
			]
		}) as unknown as Snapshot;

	it('keeps a guardian string, drops anything else, and missing means none', () => {
		expect(checkContract(snap('Pat')).people[0].guardian).toBe('Pat');
		expect(checkContract(snap(' mum@example.org ')).people[0].guardian).toBe('mum@example.org');
		expect(checkContract(snap(42)).people[0]).not.toHaveProperty('guardian');
		expect(checkContract(snap('')).people[0]).not.toHaveProperty('guardian');
		expect(checkContract(snap(undefined)).people[0]).not.toHaveProperty('guardian');
	});

	it('round-trips through the mirror', async () => {
		const s = structuredClone(fixture) as unknown as Snapshot;
		const rota = s.people[0].rota;
		s.people[0].guardian = 'Pat';
		await upsertSnapshot(db, s);
		expect((await personByRota(db, rota))?.guardian).toBe('Pat');
		delete s.people[0].guardian;
		await upsertSnapshot(db, s);
		expect(await personByRota(db, rota)).not.toHaveProperty('guardian');
	});
});

describe('a linked child who has turned 18', () => {
	const NOW = new Date('2026-12-06T12:00:00Z');
	async function linked() {
		person('Pat', 'On rota', 'pat@example.org');
		person('Sam L', 'On rota', '', 'Pat');
		const a = await askForChild(db, 'Pat', { first: 'Sam', last: 'Lee' });
		if (!a.ok) throw new Error('ask');
		await confirmLink(db, a.id, 'Sam L', 'Josh');
		return a.id;
	}
	const marker = (turns18: string) =>
		db.raw
			.prepare(
				`INSERT INTO minors (id, person, turns18, created_by, created_at, updated_by, updated_at)
				 VALUES ('m1', 'Sam L', ?, 'Josh', 'x', 'Josh', 'x')`
			)
			.run(turns18);

	it('adds one calm Needs you row once their month has passed, and never ends the link', async () => {
		const id = await linked();
		marker('2026-10');
		const rows = await childAsksForQueue(db, NOW);
		expect(rows).toEqual([{ id, name: 'Sam L', at: expect.any(String), adult: true }]);
		// Whatever the row does, the link is untouched.
		expect((await linksOfChild(db, 'Sam L')).map((l) => l.id)).toEqual([id]);
	});

	it('has no row while they are still under 18, or were never marked', async () => {
		await linked();
		expect(await childAsksForQueue(db, NOW)).toEqual([]);
		marker('2027-03');
		expect(await childAsksForQueue(db, NOW)).toEqual([]);
	});

	it('keeping the link quiets the row and changes nothing else, with an ids-only audit', async () => {
		const id = await linked();
		marker('2026-10');
		expect(await keepLink(db, id, 'Josh')).toBe(true);
		expect(await keepLink(db, id, 'Josh')).toBe(false);
		expect(await childAsksForQueue(db, NOW)).toEqual([]);
		expect((await linksOfChild(db, 'Sam L')).map((l) => l.id)).toEqual([id]);
		const [a] = rows(`SELECT detail FROM audit WHERE action = 'guardian:keep'`);
		expect(JSON.parse(String(a.detail))).toEqual({ id });
	});

	it('ending the link also ends the row', async () => {
		const id = await linked();
		marker('2026-10');
		await endLink(db, id, 'Josh');
		expect(await childAsksForQueue(db, NOW)).toEqual([]);
	});

	it('the queue words ask about an email and promise nothing happens by itself', async () => {
		const { adminQueue } = await import('#lib/admin-queue.js');
		const out = adminQueue({
			cant: [],
			asked: 0,
			offers: [],
			weeks: [],
			enquiries: 0,
			signOffs: [],
			sync: 'ok',
			now: NOW.getTime(),
			childAsks: [{ id: 4, name: 'Sam L', at: '2026-12-01T00:00:00Z', adult: true }]
		} as never);
		const row = out.find((r: { key: string }) => r.key === 'children')!;
		expect(row.title).toBe('Sam has turned 18');
		expect(row.detail).toMatch(/own email/);
		expect(row.detail).toMatch(/Nothing changes until/);
		expect(JSON.stringify(row)).not.toMatch(/red|overdue/i);
	});
});
