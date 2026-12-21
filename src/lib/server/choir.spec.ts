// The choir list (src/lib/server/choir.ts): added and taken off by worship leaders only, one live
// row per person, a taken-off person comes back by adding them again, nothing is deleted, and the
// audit rows and the page's data carry opaque keys, never a name or an address. Placeholder names.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { can } from '#lib/capabilities.js';
import { MOVED_SCREENS } from '#lib/moved-screens.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';
import {
	addChoirMember,
	choirCount,
	choirWishes,
	choirYes,
	isOnChoir,
	choirLines,
	choirPicks,
	endChoirMember,
	listChoir,
	choirSundays,
	myChoirAnswers,
	setChoirSunday
} from './choir';

const SALT = 'test-salt-not-real';

let db: ReturnType<typeof memoryD1>;

function user(id: string, name: string, email: string) {
	db.raw
		.prepare(
			`INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt)
			 VALUES (?, ?, ?, 1, '2026-11-01', '2026-11-01')`
		)
		.run(id, name, email);
}

beforeEach(async () => {
	db = memoryD1();
	const s = structuredClone(fixture) as Snapshot;
	for (const rota of ['Bailey', 'Quinn'])
		s.people.push({
			rota,
			full: `${rota} Example`,
			status: 'Not on rota',
			email: `${rota.toLowerCase()}.choir@example.org`,
			services: '',
			maxPerMonth: '',
			best: '',
			prefs: { never: '', notWith: '', notRunning: '', with: '', fav: '' },
			until: null,
			colour: ''
		});
	await seedRota(db, s);
});

const keyOf = async (label: string) => {
	const pick = (await choirPicks(db, SALT)).find((p) => p.label === label);
	if (!pick) throw new Error(`no pick for ${label}`);
	return pick.key;
};
const LEAD = ['worship:lead'] as never;

describe('who may keep the list', () => {
	it('is worship leads and admins only', () => {
		expect(can(['worship:lead'], 'choir.manage')).toBe(true);
		expect(can(['admin'], 'choir.manage')).toBe(true);
		for (const roles of [
			['volunteer'],
			['coordinator'],
			['editor'],
			['worship:member'],
			['creative:lead'],
			['guest']
		])
			expect(can(roles as never, 'choir.manage')).toBe(false);
	});

	it('is found by search at its new place behind its own capability', () => {
		const page = MOVED_SCREENS.find((p) => p.href === '/my/team/people?team=worship&view=choir');
		expect(page?.cap).toBe('choir.manage');
	});

	it('refuses an add or an end from anyone else, and writes nothing', async () => {
		const key = await keyOf('Bailey');
		for (const roles of [['volunteer'], ['coordinator'], ['worship:member']]) {
			const add = await addChoirMember(db, { roles: roles as never, key, salt: SALT, by: 'Pat' });
			expect(add).toEqual({ ok: false, reason: 'forbidden' });
			const end = await endChoirMember(db, { roles: roles as never, key, salt: SALT, by: 'Pat' });
			expect(end).toEqual({ ok: false, reason: 'forbidden' });
		}
		expect(await listChoir(db)).toEqual([]);
		expect(
			db.raw.prepare(`SELECT COUNT(*) AS n FROM audit WHERE action LIKE 'choir-%'`).get()
		).toEqual({ n: 0 });
	});
});

describe('the list', () => {
	it('adds a person once, shows first name and last initial, and leaves them out of the picker', async () => {
		const key = await keyOf('Bailey');
		expect(await addChoirMember(db, { roles: LEAD, key, salt: SALT, by: 'Pat' })).toEqual({
			ok: true,
			changed: true
		});
		expect(await addChoirMember(db, { roles: LEAD, key, salt: SALT, by: 'Pat' })).toEqual({
			ok: true,
			changed: false
		});
		expect(await choirCount(db)).toBe(1);
		expect(await isOnChoir(db, 'Bailey')).toBe(true);
		expect(await isOnChoir(db, 'Quinn')).toBe(false);
		const lines = await choirLines(db, SALT);
		expect(lines.map((l) => l.label)).toEqual(['Bailey']);
		expect((await choirPicks(db, SALT)).map((p) => p.label)).not.toContain('Bailey');
		// The page's data holds the opaque key, never the rota name or an address.
		expect(JSON.stringify(lines)).not.toMatch(/example\.org|@/);
		expect(lines[0].key).toMatch(/^[0-9a-f]{20}$/);
	});

	it('takes someone off by archiving, and adding them again brings them back', async () => {
		const key = await keyOf('Quinn');
		await addChoirMember(db, { roles: LEAD, key, salt: SALT, by: 'Pat' });
		expect(await endChoirMember(db, { roles: LEAD, key, salt: SALT, by: 'Pat' })).toEqual({
			ok: true,
			changed: true
		});
		expect(await listChoir(db)).toEqual([]);
		// Nothing deleted: the row is still there, archived.
		expect(
			db.raw.prepare(`SELECT archived_at IS NOT NULL AS gone FROM choir_members`).all()
		).toEqual([{ gone: 1 }]);
		expect(await endChoirMember(db, { roles: LEAD, key, salt: SALT, by: 'Pat' })).toEqual({
			ok: false,
			reason: 'stale'
		});
		expect(await addChoirMember(db, { roles: LEAD, key, salt: SALT, by: 'Pat' })).toEqual({
			ok: true,
			changed: true
		});
		expect(await choirCount(db)).toBe(1);
		expect(db.raw.prepare(`SELECT COUNT(*) AS n FROM choir_members`).get()).toEqual({ n: 1 });
	});

	it('refuses a key it did not make, or a name typed in', async () => {
		for (const key of ['Bailey', 'ffffffffffffffffffff', '', null]) {
			expect(await addChoirMember(db, { roles: LEAD, key, salt: SALT, by: 'Pat' })).toEqual({
				ok: false,
				reason: 'unknown'
			});
		}
		// A key made with another salt is not ours either.
		const other = await keyOf('Bailey');
		expect(
			await addChoirMember(db, { roles: LEAD, key: other, salt: 'a-different-salt', by: 'Pat' })
		).toEqual({ ok: false, reason: 'unknown' });
		expect(await listChoir(db)).toEqual([]);
	});

	it('writes audit rows that carry the opaque key only', async () => {
		const key = await keyOf('Bailey');
		await addChoirMember(db, { roles: LEAD, key, salt: SALT, by: 'Pat' });
		await endChoirMember(db, { roles: LEAD, key, salt: SALT, by: 'Pat' });
		const rows = db.raw
			.prepare(`SELECT action, detail FROM audit WHERE action LIKE 'choir-%' ORDER BY rowid`)
			.all() as {
			action: string;
			detail: string;
		}[];
		expect(rows.map((r) => r.action)).toEqual(['choir-add', 'choir-end']);
		for (const r of rows) {
			expect(r.detail).toContain(key);
			expect(r.detail).not.toMatch(/Bailey|example\.org/);
		}
	});

	it('offers a worship person off the Roster by whole name, keyed guest:<id>', async () => {
		user('u-gina', 'Gina Example', 'gina.choir@example.org');
		db.raw
			.prepare(
				`INSERT INTO team_members (subject, kind, team, level, source, granted_by, granted_at, name)
				 VALUES ('gina.choir@example.org', 'email', 'worship', 'member', 'grant', 'Pat', '2026-11-01', 'Gina Example')`
			)
			.run();
		const key = await keyOf('Gina Example');
		expect(await addChoirMember(db, { roles: LEAD, key, salt: SALT, by: 'Pat' })).toMatchObject({
			ok: true
		});
		expect((await listChoir(db)).map((m) => m.person)).toEqual(['guest:u-gina']);
		expect((await choirLines(db, SALT)).map((l) => l.label)).toEqual(['Gina Example']);
	});
});

describe('can you sing this Sunday', () => {
	it('is one answer per member and Sunday, only for someone on the list', async () => {
		const key = await keyOf('Bailey');
		await addChoirMember(db, { roles: LEAD, key, salt: SALT, by: 'Pat' });
		expect(await setChoirSunday(db, { person: 'Quinn', date: '2026-12-13', answer: 'yes' })).toBe(
			false
		);
		expect(await setChoirSunday(db, { person: 'Bailey', date: 'soon', answer: 'yes' })).toBe(false);
		expect(await setChoirSunday(db, { person: 'Bailey', date: '2026-12-13', answer: 'yes' })).toBe(
			true
		);
		expect((await myChoirAnswers(db, 'Bailey', ['2026-12-13'])).get('2026-12-13')).toBe('yes');
		await setChoirSunday(db, { person: 'Bailey', date: '2026-12-13', answer: 'no' });
		expect((await myChoirAnswers(db, 'Bailey', ['2026-12-13'])).get('2026-12-13')).toBe('no');
		const [view] = await choirSundays(db, ['2026-12-13']);
		expect(view.no).toEqual(['Bailey']);
		expect(view.yes).toEqual([]);
		expect(view.waiting).toBe(0);
		await setChoirSunday(db, { person: 'Bailey', date: '2026-12-13', answer: null });
		expect((await myChoirAnswers(db, 'Bailey', ['2026-12-13'])).size).toBe(0);
		expect((await choirSundays(db, ['2026-12-13']))[0].waiting).toBe(1);
	});
});

describe('someone who has left the list', () => {
	it('is no longer counted as singing, nor as a suggestion still worth asking about', async () => {
		const key = await keyOf('Bailey');
		await addChoirMember(db, { roles: LEAD, key, salt: SALT, by: 'Pat' });
		await setChoirSunday(db, { person: 'Bailey', date: '2026-12-27', answer: 'yes' });
		await setChoirSunday(db, {
			person: 'Bailey',
			date: '2026-12-27',
			answer: 'no',
			suggested: 'Quinn',
			told: true
		});
		await setChoirSunday(db, { person: 'Bailey', date: '2027-01-03', answer: 'yes' });
		expect(await choirYes(db, '2026-12-27', '2027-01-03')).toEqual([
			{ date: '2027-01-03', person: 'Bailey' }
		]);
		const wish = { today: '2026-12-20', after: '2000-01-01', before: '2999-01-01' };
		expect(await choirWishes(db, wish)).toHaveLength(1);
		await endChoirMember(db, { roles: LEAD, key, salt: SALT, by: 'Pat' });
		expect(await choirYes(db, '2026-12-27', '2027-01-03')).toEqual([]);
		expect(await choirWishes(db, wish)).toEqual([]);
	});
});
