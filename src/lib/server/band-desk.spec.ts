// The band desk (step 2): lazy services from the template, the guarded seat write and its Undo,
// positions and templates, adding band people, the Needs you rows, and who may do what.
// Placeholder names only.
import { describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import {
	DEFAULT_POSITIONS,
	bandMonthMax,
	factsFor,
	serviceKey,
	serviceWarnings,
	slotWarnings
} from '#lib/band.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { can } from '#lib/capabilities.js';
import { adminGroupsFor, adminPagesFor } from '#lib/admin-nav.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { saveHubSettings } from './hub-settings';
import { seedRota } from './rota-seed.testutil';
import {
	archivePosition,
	bandForQueue,
	ensureBandServices,
	listBandPeople,
	listBandServices,
	listPositions,
	listTemplate,
	reorderPositions,
	requireBandOn,
	savePosition,
	saveTemplate,
	setBandMember,
	setBandService,
	setBandSkill,
	setBandSlot
} from './band-rota';

const FROM = '2026-11-20';
const TO = '2026-12-31';
const SUNDAY = '2026-12-06';

const snap = () => {
	const s = structuredClone(fixture) as Snapshot;
	for (const [rota, full] of [
		['Bailey', 'Bailey Example'],
		['Quinn', 'Quinn Example']
	])
		s.people.push({
			rota,
			full,
			status: 'Not on rota',
			email: `${rota.toLowerCase()}.band@example.com`,
			services: '',
			maxPerMonth: '',
			best: '',
			prefs: { never: '', notWith: '', notRunning: '', with: '', fav: '' },
			until: null,
			colour: ''
		});
	return s;
};

async function ready(on = true) {
	const db = memoryD1();
	await seedRota(db, snap());
	if (on) await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, bandRota: true }, 'test', 'Pat');
	for (const rota of ['Bailey', 'Quinn'])
		await setBandMember(db, { rota, on: true, expected: false, by: 'Pat' });
	return db;
}

const contKey = serviceKey(SUNDAY, 'cont');

describe('lazy services', () => {
	it('makes a Contemporary (needed) and a Traditional (not needed) service per Sunday, with the template seats', async () => {
		const db = await ready();
		await ensureBandServices(db, FROM, TO, 'Pat');
		const list = await listBandServices(db, FROM, TO);
		const cont = list.find((s) => s.key === contKey)!;
		expect(cont).toMatchObject({ kind: 'cont', needed: true });
		expect(cont.seats).toHaveLength(9);
		// The optional seat is marked, and seats come in position order.
		expect(cont.seats.find((s) => s.positionId === 'electric')?.optional).toBe(true);
		expect(cont.seats[0].positionId).toBe('leader');
		const trad = list.find((s) => s.key === serviceKey(SUNDAY, 'trad'))!;
		expect(trad).toMatchObject({ kind: 'trad', needed: false });
		expect(trad.seats).toEqual([]);
	});

	it('is idempotent and never touches a held seat', async () => {
		const db = await ready();
		await ensureBandServices(db, FROM, TO, 'Pat');
		await setBandSlot(db, {
			serviceKey: contKey,
			positionId: 'keys',
			seat: 1,
			person: 'Bailey',
			expected: '',
			by: 'Pat'
		});
		await ensureBandServices(db, FROM, TO, 'Pat');
		const cont = (await listBandServices(db, FROM, TO)).find((s) => s.key === contKey)!;
		expect(cont.seats).toHaveLength(9);
		expect(cont.seats.find((s) => s.positionId === 'keys')?.person).toBe('Bailey');
	});

	it('a template change adds seats and puts away empty ones, keeping held ones', async () => {
		const db = await ready();
		await ensureBandServices(db, FROM, TO, 'Pat');
		await setBandSlot(db, {
			serviceKey: contKey,
			positionId: 'vocals',
			seat: 2,
			person: 'Quinn',
			expected: '',
			by: 'Pat'
		});
		const rows = (await listTemplate(db, 'cont')).map((r) =>
			r.positionId === 'vocals'
				? { ...r, needed: 1 }
				: r.positionId === 'drums'
					? { ...r, needed: 2 }
					: r
		);
		expect(await saveTemplate(db, { kind: 'cont', rows, by: 'Pat' })).toEqual({ ok: true });
		await ensureBandServices(db, FROM, TO, 'Pat');
		const cont = (await listBandServices(db, FROM, TO)).find((s) => s.key === contKey)!;
		expect(cont.seats.filter((s) => s.positionId === 'drums')).toHaveLength(2);
		// Vocals seat 2 is held, so it stays; vocals seat 1 stays too.
		expect(cont.seats.filter((s) => s.positionId === 'vocals').map((s) => s.person)).toEqual([
			'',
			'Quinn'
		]);
	});

	it('takes the needed toggle and the kind defaults, guarded on the version', async () => {
		const db = await ready();
		await ensureBandServices(db, FROM, TO, 'Pat');
		const trad = (await listBandServices(db, FROM, TO)).find(
			(s) => s.key === serviceKey(SUNDAY, 'trad')
		)!;
		const r = await setBandService(db, {
			serviceKey: trad.key,
			version: trad.version,
			needed: true,
			callTime: '8:15',
			by: 'Pat'
		});
		expect(r).toEqual({ ok: true, version: trad.version + 1 });
		// The same version again is stale.
		expect(
			await setBandService(db, {
				serviceKey: trad.key,
				version: trad.version,
				needed: false,
				by: 'Pat'
			})
		).toEqual({ ok: false, reason: 'stale' });
		const now = (await listBandServices(db, FROM, TO)).find((s) => s.key === trad.key)!;
		expect(now).toMatchObject({ needed: true, callTime: '8:15' });
	});
});

describe('the guarded seat write and Undo', () => {
	const put = (
		db: Awaited<ReturnType<typeof ready>>,
		person: string,
		expected: string,
		extra = {}
	) =>
		setBandSlot(db, {
			serviceKey: contKey,
			positionId: 'bass',
			seat: 1,
			person,
			expected,
			by: 'Pat',
			...extra
		});

	it('fills a seat, refuses a stale write and says who holds it now', async () => {
		const db = await ready();
		await ensureBandServices(db, FROM, TO, 'Pat');
		expect(await put(db, 'Bailey', '')).toMatchObject({ ok: true, person: 'Bailey', was: '' });
		// Someone else still thinks the seat is open.
		expect(await put(db, 'Quinn', '')).toEqual({ ok: false, reason: 'stale', now: 'Bailey' });
		const cont = (await listBandServices(db, FROM, TO)).find((s) => s.key === contKey)!;
		expect(cont.seats.find((s) => s.positionId === 'bass')?.person).toBe('Bailey');
	});

	it('refuses a stale row version', async () => {
		const db = await ready();
		await ensureBandServices(db, FROM, TO, 'Pat');
		const first = await put(db, 'Bailey', '');
		expect(first.ok && first.version).toBe(2);
		// Right person, old version.
		expect(await put(db, 'Quinn', 'Bailey', { version: 1 })).toMatchObject({
			ok: false,
			reason: 'stale'
		});
		expect(await put(db, 'Quinn', 'Bailey', { version: 2 })).toMatchObject({ ok: true });
	});

	it('Undo is the same guarded write the other way, and refuses when the seat moved on', async () => {
		const db = await ready();
		await ensureBandServices(db, FROM, TO, 'Pat');
		await put(db, 'Bailey', '');
		// Undo: back to open, expecting Bailey.
		expect(await put(db, '', 'Bailey', { undo: true })).toMatchObject({ ok: true, person: '' });
		await put(db, 'Quinn', '');
		// A stale Undo (expects Bailey, Quinn holds it) changes nothing.
		expect(await put(db, '', 'Bailey', { undo: true })).toEqual({
			ok: false,
			reason: 'stale',
			now: 'Quinn'
		});
		const kinds = (
			db.raw.prepare(`SELECT kind FROM band_history ORDER BY id`).all() as { kind: string }[]
		).map((r) => r.kind);
		expect(kinds).toEqual(['seat', 'seat-undo', 'seat']);
	});

	it('only a live band member fits in a seat, and a seat that is not there says so', async () => {
		const db = await ready();
		await ensureBandServices(db, FROM, TO, 'Pat');
		expect(await put(db, 'Sam', '')).toEqual({ ok: false, reason: 'not-member' });
		expect(
			await setBandSlot(db, {
				serviceKey: contKey,
				positionId: 'organ',
				seat: 1,
				person: 'Bailey',
				expected: '',
				by: 'Pat'
			})
		).toEqual({ ok: false, reason: 'no-seat' });
	});

	it('writes history words and audit ids, never a name or an email', async () => {
		const db = await ready();
		await ensureBandServices(db, FROM, TO, 'Pat');
		await put(db, 'Bailey', '');
		const h = db.raw.prepare(`SELECT was_value, now_value FROM band_history`).all();
		expect(h).toEqual([{ was_value: 'open', now_value: 'filled' }]);
		const a = db.raw.prepare(`SELECT detail FROM audit WHERE action = 'band-slot'`).all() as {
			detail: string;
		}[];
		expect(a).toHaveLength(1);
		expect(a[0].detail).not.toMatch(/Bailey|@/);
	});
});

describe('positions, skills and members', () => {
	it('adds, renames, reorders and archives; ids are permanent', async () => {
		const db = await ready();
		const added = await savePosition(db, { name: 'Flute', kind: 'instrument', by: 'Pat' });
		expect(added).toEqual({ ok: true, id: 'flute' });
		// A second one of the same name gets its own id.
		expect(await savePosition(db, { name: 'Flute', kind: 'instrument', by: 'Pat' })).toEqual({
			ok: true,
			id: 'flute-2'
		});
		await savePosition(db, { id: 'keys', name: 'Keys', kind: 'instrument', by: 'Pat' });
		expect((await listPositions(db)).find((p) => p.id === 'keys')?.name).toBe('Keys');
		await reorderPositions(db, ['drums', 'bass'], 'Pat');
		const ids = (await listPositions(db)).map((p) => p.id);
		expect(ids.slice(0, 2)).toEqual(['drums', 'bass']);
		expect(ids).toHaveLength(DEFAULT_POSITIONS.length + 2);
		expect(await archivePosition(db, { id: 'flute-2', today: SUNDAY, by: 'Pat' })).toEqual({
			ok: true,
			id: 'flute-2'
		});
		expect((await listPositions(db)).some((p) => p.id === 'flute-2')).toBe(false);
		expect(await savePosition(db, { name: 'x', kind: 'nope', by: 'Pat' })).toEqual({
			ok: false,
			reason: 'invalid'
		});
	});

	it('refuses to archive a position someone holds on a coming service', async () => {
		const db = await ready();
		await ensureBandServices(db, FROM, TO, 'Pat');
		await setBandSlot(db, {
			serviceKey: contKey,
			positionId: 'bass',
			seat: 1,
			person: 'Bailey',
			expected: '',
			by: 'Pat'
		});
		expect(await archivePosition(db, { id: 'bass', today: '2026-12-01', by: 'Pat' })).toEqual({
			ok: false,
			reason: 'in-use'
		});
		// Once that service is past, it may go.
		expect(await archivePosition(db, { id: 'bass', today: '2026-12-20', by: 'Pat' })).toMatchObject(
			{
				ok: true
			}
		);
	});

	it('sets and clears a skill with a stale guard, for a member only', async () => {
		const db = await ready();
		const base = { rota: 'Bailey', positionId: 'keys', by: 'Pat' };
		expect(await setBandSkill(db, { ...base, level: 'plays', expected: null })).toEqual({
			ok: true
		});
		expect(await setBandSkill(db, { ...base, level: 'leads', expected: null })).toEqual({
			ok: false,
			reason: 'stale'
		});
		expect((await listBandPeople(db, { withContact: false })).members[0].skills).toEqual({
			keys: 'plays'
		});
		expect(await setBandSkill(db, { ...base, level: null, expected: 'plays' })).toEqual({
			ok: true
		});
		expect((await listBandPeople(db, { withContact: false })).members[0].skills).toEqual({});
		expect(
			await setBandSkill(db, { ...base, rota: 'Sam', level: 'plays', expected: null })
		).toEqual({ ok: false, reason: 'not-member' });
	});

	it('keeps emails to the people who may read them', async () => {
		const db = await ready();
		const open = await listBandPeople(db, { withContact: true });
		const shut = await listBandPeople(db, { withContact: false });
		expect(open.members.every((m) => m.email.endsWith('@example.com'))).toBe(true);
		expect(shut.members.every((m) => m.email === '')).toBe(true);
	});

	it('a person not on the Roster cannot be put on the band, unless the Roster write was just accepted', async () => {
		const db = await ready();
		expect(
			await setBandMember(db, { rota: 'Newbie', on: true, expected: false, by: 'Pat' })
		).toEqual({
			ok: false,
			reason: 'not-roster'
		});
		expect(
			await setBandMember(db, {
				rota: 'Newbie',
				on: true,
				expected: false,
				by: 'Pat',
				rosterAccepted: true
			})
		).toEqual({ ok: true, changed: true });
	});
});

describe('warnings', () => {
	const services = [
		{
			key: 'a:cont',
			date: '2026-12-06',
			seats: [{ positionId: 'keys', seat: 1, person: 'Bailey' }]
		},
		{
			key: 'b:cont',
			date: '2026-12-13',
			seats: [{ positionId: 'bass', seat: 1, person: 'Bailey' }]
		},
		{ key: 'c:cont', date: '2027-01-03', seats: [] }
	];
	const bailey = { rota: 'Bailey', max: 2, skills: { keys: 'plays', bass: 'learning' } as const };

	it('says away, busy, past the monthly limit and who does not play the position', () => {
		const f = factsFor({
			person: { ...bailey, skills: { ...bailey.skills } },
			service: {
				key: 'd:cont',
				date: '2026-12-20',
				seats: [{ positionId: 'bass', seat: 1, person: 'Bailey' }]
			},
			positionId: 'drums',
			seat: 1,
			services: [...services, { key: 'd:cont', date: '2026-12-20', seats: [] }],
			away: [{ kind: 'range', from: '2026-12-19', to: '2026-12-21', week: null }]
		});
		expect(f).toMatchObject({ away: true, busy: true, monthCount: 2, max: 2, level: null });
		expect(slotWarnings(f).map((w) => w.kind)).toEqual(['away', 'busy', 'monthly', 'position']);
	});

	it('is quiet for a clear pick, and "learning" is its own gentle word', () => {
		const clear = factsFor({
			person: { ...bailey, skills: { ...bailey.skills } },
			service: services[2],
			positionId: 'keys',
			seat: 1,
			services,
			away: []
		});
		expect(slotWarnings(clear)).toEqual([]);
		const learning = factsFor({
			person: { ...bailey, skills: { ...bailey.skills } },
			service: services[2],
			positionId: 'bass',
			seat: 1,
			services,
			away: []
		});
		expect(slotWarnings(learning)).toEqual([{ kind: 'position', word: 'Still learning this' }]);
		expect(bandMonthMax('3')).toBe(3);
		expect(bandMonthMax('')).toBe(0);
	});

	it('names a service with no worship leader or short of the minimum band, never an error', () => {
		const none = serviceWarnings([]);
		expect(none.map((w) => w.kind)).toEqual(['no-leader', 'short']);
		expect(none[1].word).toMatch(/^Short of the minimum band/);
		const full = serviceWarnings([
			{ positionId: 'leader', person: 'Bailey' },
			{ positionId: 'vocals', person: 'Quinn' },
			{ positionId: 'keys', person: 'Pat' }
		]);
		expect(full).toEqual([]);
	});
});

describe('Needs you', () => {
	it('lists the coming services still short, only for band.manage and only while the switch is on', async () => {
		const db = await ready();
		await ensureBandServices(db, '2026-12-01', '2026-12-31', 'Pat');
		const rows = await bandForQueue(db, true, '2026-12-01', '2026-12-21');
		expect(rows.map((r) => r.date)).toEqual(['2026-12-06', '2026-12-13', '2026-12-20']);
		expect(rows[0].words[0]).toMatch(/^No worship leader/);
		expect(await bandForQueue(db, false, '2026-12-01', '2026-12-21')).toEqual([]);
		const off = await ready(false);
		expect(await bandForQueue(off, true, '2026-12-01', '2026-12-21')).toEqual([]);
	});

	it('counts a Sunday nobody opened yet as an empty Contemporary service', async () => {
		const db = await ready();
		const rows = await bandForQueue(db, true, '2026-12-01', '2026-12-08');
		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({ date: SUNDAY, kind: 'cont' });
	});

	it('goes quiet once the band is complete', async () => {
		const db = await ready();
		await ensureBandServices(db, '2026-12-01', '2026-12-08', 'Pat');
		for (const [positionId, person] of [
			['leader', 'Bailey'],
			['vocals', 'Quinn'],
			['keys', 'Bailey']
		] as const)
			// Bailey twice is only a warning; the queue asks about the band's shape.
			await setBandSlot(db, {
				serviceKey: contKey,
				positionId,
				seat: 1,
				person,
				expected: '',
				by: 'Pat'
			});
		expect(await bandForQueue(db, true, '2026-12-01', '2026-12-08')).toEqual([]);
	});
});

describe('who may do what', () => {
	it('a worship member reads only; an AV volunteer and an AV coordinator cannot manage', () => {
		for (const roles of [
			['worship:member'],
			['volunteer'],
			['volunteer', 'coordinator']
		] as const) {
			expect(can([...roles], 'band.manage')).toBe(false);
			expect(can([...roles], 'band.people')).toBe(false);
		}
		expect(can(['worship:member'], 'band.read')).toBe(true);
		expect(can(['volunteer'], 'band.read')).toBe(false);
		expect(can(['volunteer', 'coordinator'], 'band.read')).toBe(true);
		expect(can(['guest', 'worship:lead'], 'band.manage')).toBe(true);
		expect(can(['guest', 'worship:lead'], 'band.people')).toBe(true);
		// A worship lead holds no roster capability: the desk only ever adds people as band people.
		expect(can(['guest', 'worship:lead'], 'roster.edit')).toBe(false);
	});

	it('the pages are in the leaders area: a worship lead sees Band, a coordinator sees the Schedule view only', () => {
		const lead = adminPagesFor(['guest', 'worship:lead']).map((p) => p.href);
		expect(lead).toEqual(
			expect.arrayContaining([
				'/admin/worship/band',
				'/admin/worship/band/people',
				'/admin/worship/band/choir',
				'/admin/worship/band/setup'
			])
		);
		const coordinator = adminPagesFor(['volunteer', 'coordinator']).map((p) => p.href);
		expect(coordinator).toContain('/admin/worship/band');
		expect(coordinator).not.toContain('/admin/worship/band/people');
		expect(coordinator).not.toContain('/admin/worship/band/choir');
		expect(coordinator).not.toContain('/admin/worship/band/setup');
		// Its own Band destination since 2026-12-10 (led from the Worship workspace): two places since
		// docs/LEADER-PAGES-PLAN.md step 4, Band rota and Band people, each with its views.
		const band = adminGroupsFor(['guest', 'worship:lead']).find((g) => g.key === 'band');
		expect(band?.href).toBe('/admin/worship/band');
		expect(band?.tabs.map((c) => c.label)).toEqual(['Band rota', 'Band people']);
	});

	it('every page is a plain 404 while the setting is off', async () => {
		const off = await ready(false);
		await expect(requireBandOn(off)).rejects.toMatchObject({ status: 404 });
		const on = await ready(true);
		await expect(requireBandOn(on)).resolves.toBeUndefined();
	});
});
