// Who may sign in, from the hub: AV rota step A4 (docs/REFERENCE.md "AV rota in the hub" and
// "Accounts"). The C10 copy, the comparison, the same answer from D1 and from the Sheet mirror, and
// the admins-only edit on the Roles screen. Placeholder names only; never a real Sheet.
import { describe, expect, it, vi } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import fixture from '../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { avCheck } from './av-rota';
import {
	addLeader,
	avAccessCheck,
	compareAccess,
	hubSignIn,
	importLeaders,
	listLeaders,
	readAvAccess
} from './av-access';
import { accessByEmail } from './sign-in-access';
import { syncFromSheet } from './sync';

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
	await upsertSnapshot(db, s);
	await avCheck(db, s, false);
	await avAccessCheck(db, s, false);
	return { db, s };
}

const answers = async (db: Db, s: Snapshot) => {
	const out: Record<string, unknown> = {};
	for (const p of s.people) out[p.rota] = await accessByEmail(db, p.email, '');
	return out;
};

describe('importLeaders', () => {
	it('copies Setup C10, archives a name it drops, and a second run changes nothing', async () => {
		const db = memoryD1();
		const at = new Date('2026-01-01T00:00:00Z');
		await importLeaders(db, 'Sam, Drew and Pat', at);
		expect(await names(db)).toEqual(['Drew', 'Pat', 'Sam']);
		await importLeaders(db, 'Sam and Drew', at);
		expect(await names(db)).toEqual(['Drew', 'Sam']);
		await importLeaders(db, 'sam and Drew', at);
		expect(await names(db)).toEqual(['Drew', 'Sam']);
		// Archived, never deleted.
		const rows = db.raw.prepare(`SELECT count(*) AS n FROM av_leaders`).get() as { n: number };
		expect(rows.n).toBe(3);
	});
});

describe('compareAccess', () => {
	it('agrees for every Roster row and every C10 name after the copy', async () => {
		const { db, s } = await ready();
		const state = (await readAvAccess(db))!;
		expect(state.hubOn).toBe(false);
		expect(state.differ).toBe(0);
		expect(state.checked).toBe(s.people.length);
		expect(state.cleanSince).not.toBeNull();
	});

	it('counts a C10 name with no Roster row, and a status that differs', async () => {
		const { db, s } = await ready();
		s.setup.coordinators = `${C10} and Quinn`;
		await avAccessCheck(db, s, false);
		expect(await compareAccess(db, s)).toEqual({ checked: s.people.length + 1, differ: 0 });
		db.raw.exec(`UPDATE av_people SET status = 'Paused' WHERE rota = 'Pat'`);
		expect(await compareAccess(db, s)).toEqual({ checked: s.people.length + 1, differ: 1 });
		db.raw.exec(`UPDATE av_leaders SET archived_at = 'x' WHERE rota = 'Drew'`);
		expect((await compareAccess(db, s)).differ).toBe(2);
	});
});

describe('sign-in from the hub', () => {
	it('gives the same answer for everyone from D1 as from the Sheet mirror', async () => {
		const { db, s } = await ready();
		const fromSheet = await answers(db, s);
		expect(await hubSignIn(db)).toBe(false);
		await avAccessCheck(db, s, true);
		expect(await hubSignIn(db)).toBe(true);
		expect(await answers(db, s)).toEqual(fromSheet);
		// A C10 leader who is Paused still signs in, as a leader, both ways.
		const drew = s.people.find((p) => p.rota === 'Drew')!;
		expect((fromSheet.Drew as { role: string }).role).toBe('coordinator');
		expect((await accessByEmail(db, drew.email, ''))!.role).toBe('coordinator');
	});

	it('lets someone on the Creative rota only sign in with the hub on (no av_people row)', async () => {
		const s = snap();
		s.people.push({
			...s.people.find((p) => p.rota === 'Pat')!,
			rota: 'Quinn',
			email: 'quinn@example.com',
			status: 'Not on rota',
			creativeRota: true
		});
		const { db } = await ready(s);
		await avAccessCheck(db, s, true);
		db.raw.exec(`DELETE FROM av_people WHERE rota = 'Quinn'`);
		expect(await accessByEmail(db, 'quinn@example.com', '')).toMatchObject({
			name: 'Quinn',
			role: 'volunteer'
		});
		// Someone on neither rota still gets nothing.
		db.raw.exec(`UPDATE people SET creative_rota = 0 WHERE rota = 'Quinn'`);
		expect(await accessByEmail(db, 'quinn@example.com', '')).toBeNull();
	});

	it('reads the hub once on, and the Sheet again once off', async () => {
		const { db, s } = await ready();
		const pat = s.people.find((p) => p.rota === 'Pat')!;
		await avAccessCheck(db, s, true);
		db.raw.exec(`UPDATE av_people SET status = 'Paused' WHERE rota = 'Pat'`);
		expect(await accessByEmail(db, pat.email, '')).toBeNull();
		// Deleting the secret: the next pull records it off and sign-in reads the mirror again.
		await avAccessCheck(db, s, false);
		expect((await accessByEmail(db, pat.email, ''))!.role).toBe('volunteer');
	});

	it('never copies C10 once the hub has been the master', async () => {
		const { db, s } = await ready();
		await avCheck(db, s, true);
		s.setup.coordinators = 'Pat';
		await avAccessCheck(db, s, false);
		expect(await names(db)).toEqual(['Drew', 'Sam']);
	});

	it('runs on every pull, and a failure never stops the pull', async () => {
		const db = memoryD1();
		const e = { DB: db, SHEET_SECRET: 's'.repeat(64), SHEET_URL: 'https://script.example/exec' };
		const fetcher = vi.fn(
			async () =>
				new Response(JSON.stringify(snap()), { headers: { 'content-type': 'application/json' } })
		) as unknown as typeof fetch;
		await syncFromSheet(e, { fetcher });
		expect(await names(db)).toEqual(['Drew', 'Sam']);
		expect((await readAvAccess(db))!.differ).toBe(0);
		db.raw.exec('DROP TABLE av_leaders');
		const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
		await expect(syncFromSheet(e, { fetcher, force: true })).resolves.toMatchObject({
			changed: true
		});
		spy.mockRestore();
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

	it('refuses everyone but admins, and refuses admins too until the hub is the master', async () => {
		const { db } = await ready();
		env.DB = db;
		await expect(act('leaderAdd', leader, { person: 'Pat' })).rejects.toSatisfy(isHttpError);
		const off = await act('leaderAdd', admin, { person: 'Pat' });
		expect(off.status).toBe(400);
		expect(await names(db)).toEqual(['Drew', 'Sam']);
		expect(await addLeader(db, 'Pat', 'Sam')).toEqual({ ok: false, reason: 'off' });
	});

	it('an admin adds and takes off a leader, audited by id only', async () => {
		const { db, s } = await ready();
		env.DB = db;
		await avAccessCheck(db, s, true);
		expect((await act('leaderAdd', admin, { person: 'pat' })).ok).toBe(true);
		expect(await names(db)).toEqual(['Drew', 'Pat', 'Sam']);
		expect((await act('leaderAdd', admin, { person: 'Pat' })).status).toBe(409);
		expect((await act('leaderAdd', admin, { person: 'Quinn' })).status).toBe(400);
		const pat = s.people.find((p) => p.rota === 'Pat')!;
		expect((await accessByEmail(db, pat.email, ''))!.role).toBe('coordinator');
		const id = (await listLeaders(db)).find((l) => l.rota === 'Pat')!.id;
		expect((await act('leaderRemove', admin, { id: String(id) })).ok).toBe(true);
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
		// The load shows the list and the check, counts only.
		const data = (await roles.load({
			locals: admin,
			url,
			depends: () => {}
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
		} as any)) as { avLeaders: { hubOn: boolean; check: unknown } };
		expect(data.avLeaders.hubOn).toBe(true);
		expect(data.avLeaders.check).toMatchObject({ checked: s.people.length });
	});
});
