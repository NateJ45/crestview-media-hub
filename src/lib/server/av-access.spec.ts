// Who may sign in, from the hub: AV rota step A4 (docs/REFERENCE.md "AV rota in the hub" and
// "Accounts"). The C10 copy, the comparison, the same answer from D1 and from the Sheet mirror, and
// the admins-only edit on the Roles screen. Placeholder names only; never a real Sheet.
import { describe, expect, it } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import fixture from '../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';
import { addLeader, seedLeaders, listLeaders } from './av-access';
import { accessByEmail } from './sign-in-access';
import { refreshMirror } from './sync';

// The route reads its env from this global when it loads (the adapter's `cloudflare:workers`).
const env: { DB: ReturnType<typeof memoryD1>; ADMIN_EMAILS?: string } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const roles = await import('../../routes/(admin)/admin/people/roles/+page.server.js');

type Db = ReturnType<typeof memoryD1>;
const C10 = 'Sam and Drew';
const snap = () => {
	const s = structuredClone(fixture) as Snapshot;
	s.setup.coordinators = C10;
	return s;
};
const names = (db: Db) => listLeaders(db).then((l) => l.map((x) => x.rota));
const auditRows = (db: Db) =>
	(
		db.raw.prepare(`SELECT who, action, detail FROM audit ORDER BY id`).all() as Record<
			string,
			string
		>[]
	).map((r) => ({ ...r }));

/** A database with the mirror, the A1 tables and the A4 list filled from one snapshot. */
async function ready(s = snap()) {
	const db = memoryD1();
	await seedRota(db, s);
	return { db, s };
}

const answers = async (db: Db, s: Snapshot) => {
	const out: Record<string, unknown> = {};
	for (const p of s.people) out[p.rota] = await accessByEmail(db, p.email, '');
	return out;
};

describe('seedLeaders', () => {
	it('copies Setup C10, archives a name it drops, and a second run changes nothing', async () => {
		const db = memoryD1();
		const at = new Date('2026-01-01T00:00:00Z');
		await seedLeaders(db, 'Sam, Drew and Pat', at);
		expect(await names(db)).toEqual(['Drew', 'Pat', 'Sam']);
		await seedLeaders(db, 'Sam and Drew', at);
		expect(await names(db)).toEqual(['Drew', 'Sam']);
		await seedLeaders(db, 'sam and Drew', at);
		expect(await names(db)).toEqual(['Drew', 'Sam']);
		// Archived, never deleted.
		const rows = db.raw.prepare(`SELECT count(*) AS n FROM av_leaders`).get() as { n: number };
		expect(rows.n).toBe(3);
	});
});

describe('sign-in from the hub', () => {
	it('answers from the hub tables for everyone, a Paused C10 leader included', async () => {
		const { db, s } = await ready();
		const got = await answers(db, s);
		const drew = s.people.find((p) => p.rota === 'Drew')!;
		expect((got.Drew as { role: string }).role).toBe('coordinator');
		expect((await accessByEmail(db, drew.email, ''))!.role).toBe('coordinator');
		const pat = s.people.find((p) => p.rota === 'Pat')!;
		expect((await accessByEmail(db, pat.email, ''))!.role).toBe('volunteer');
	});

	it('lets someone on the Creative rota only sign in (no av_people row)', async () => {
		const s = snap();
		s.people.push({
			...s.people.find((p) => p.rota === 'Pat')!,
			rota: 'Quinn',
			email: 'quinn@example.com',
			status: 'Not on rota',
			creativeRota: true
		});
		const { db } = await ready(s);
		db.raw.exec(`DELETE FROM av_people WHERE rota = 'Quinn'`);
		expect(await accessByEmail(db, 'quinn@example.com', '')).toMatchObject({
			name: 'Quinn',
			role: 'volunteer'
		});
		// Someone on neither rota still gets nothing.
		db.raw.exec(`UPDATE people SET creative_rota = 0 WHERE rota = 'Quinn'`);
		expect(await accessByEmail(db, 'quinn@example.com', '')).toBeNull();
	});

	it('reads av_people, so a Paused person stops signing in', async () => {
		const { db, s } = await ready();
		const pat = s.people.find((p) => p.rota === 'Pat')!;
		db.raw.exec(`UPDATE av_people SET status = 'Paused' WHERE rota = 'Pat'`);
		expect(await accessByEmail(db, pat.email, '')).toBeNull();
	});

	it('the pull fills the leaders from the seed and a changed snapshot never re-copies C10', async () => {
		const db = memoryD1();
		await seedRota(db, snap());
		expect(await names(db)).toEqual(['Drew', 'Sam']);
		await refreshMirror({ DB: db }, { force: true });
		expect(await names(db)).toEqual(['Drew', 'Sam']);
	});
});

describe('the Roles screen', () => {
	const locals = (r: AnyRole[], role: 'admin' | 'coordinator'): App.Locals => ({
		user: { id: 'u1', email: 'admin@example.com', name: 'Sam' },
		rota: 'Sam',
		role,
		roles: r,
		shared: false,
		onRota: true
	});
	const admin = locals(['admin', 'coordinator', 'volunteer'], 'admin');
	const leader = locals(['coordinator', 'volunteer'], 'coordinator');
	const url = new URL('https://hub.example/admin/people/roles');
	const post = (o: Record<string, string>) => {
		const f = new FormData();
		for (const [k, v] of Object.entries(o)) f.append(k, v);
		return new Request('https://hub.example/x', { method: 'POST', body: f });
	};
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	const act = (name: string, l: App.Locals, o: Record<string, string>): Promise<any> =>
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		(roles.actions as any)[name]({ request: post(o), locals: l, url });

	it('refuses everyone but admins', async () => {
		const { db } = await ready();
		env.DB = db;
		await expect(
			act('set', leader, { who: 'rota:pat', field: 'av', value: 'lead' })
		).rejects.toSatisfy(isHttpError);
		expect(await names(db)).toEqual(['Drew', 'Sam']);
		expect(await addLeader(db, 'Pat', 'Sam')).toMatchObject({ ok: true });
	});

	it('an admin adds and takes off a leader, audited by id only', async () => {
		const { db, s } = await ready();
		env.DB = db;
		// Pat's AV select: Leader puts them on the leaders list, the one write behind it.
		const set = (who: string, value: string) => act('set', admin, { who, field: 'av', value });
		expect((await set('rota:pat', 'lead')).ok).toBe(true);
		expect(await names(db)).toEqual(['Drew', 'Pat', 'Sam']);
		// Again: already a leader, nothing more is written.
		expect((await set('rota:Pat', 'lead')).ok).toBe(true);
		expect(await names(db)).toEqual(['Drew', 'Pat', 'Sam']);
		expect((await set('rota:quinn', 'lead')).status).toBe(400);
		const pat = s.people.find((p) => p.rota === 'Pat')!;
		expect((await accessByEmail(db, pat.email, ''))!.role).toBe('coordinator');
		const id = (await listLeaders(db)).find((l) => l.rota === 'Pat')!.id;
		expect((await set('rota:pat', 'member')).ok).toBe(true);
		expect((await accessByEmail(db, pat.email, ''))!.role).toBe('volunteer');
		const rows = auditRows(db).filter((r) => r.action.startsWith('av.leader'));
		expect(rows).toEqual([
			{ who: 'Sam', action: 'av.leader.add', detail: JSON.stringify({ id }) },
			{ who: 'Sam', action: 'av.leader.remove', detail: JSON.stringify({ id }) }
		]);
		for (const r of auditRows(db)) {
			expect(r.detail).not.toMatch(/@/);
			expect(r.detail).not.toMatch(/Pat/);
		}
		// The load marks the two leaders on their own rows.
		const data = (await roles.load({
			locals: admin,
			url,
			depends: () => {}
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
		} as any)) as { rows: { leaderId: number | null }[] };
		expect(data.rows.filter((r) => r.leaderId !== null)).toHaveLength(2);
	});
});
