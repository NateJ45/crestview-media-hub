// The worship band rota foundations: the migration, members, positions and templates, the overlay,
// and sign-in for a band-only person. Placeholder names only.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { DEFAULT_POSITIONS, DEFAULT_TEMPLATES } from '#lib/band.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { can, mayLead } from '#lib/capabilities.js';
import { landingFor } from './access';
import { memoryD1 } from './d1-sqlite.testutil';
import { listPeople } from './db';
import { refreshMirror } from './sync';
import { accessByEmail } from './sign-in-access';
import { saveHubSettings } from './hub-settings';
import { seedRota } from './rota-seed.testutil';
import {
	bandOn,
	listBandMembers,
	listPositions,
	listTemplate,
	readBand,
	setBandMember
} from './band-rota';

const snap = () => {
	const s = structuredClone(fixture) as Snapshot;
	// A Roster person who is not on the AV rota: the band-only case.
	s.people.push({
		rota: 'Bailey',
		full: 'Bailey Example',
		status: 'Not on rota',
		email: 'bailey.band@example.com',
		services: '',
		maxPerMonth: '',
		best: '',
		prefs: { never: '', notRunning: '', with: '', notWith: '', fav: '' },
		until: null,
		colour: ''
	});
	return s;
};

async function ready(on = true) {
	const db = memoryD1();
	await seedRota(db, snap());
	if (on) await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, bandRota: true }, 'test', 'Pat');
	return { DB: db };
}

const tables = (db: ReturnType<typeof memoryD1>) =>
	(
		db.raw
			.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'band_%'`)
			.all() as { name: string }[]
	).map((r) => r.name);

describe('the migration', () => {
	it('makes every band table', async () => {
		const db = memoryD1();
		expect(tables(db).sort()).toEqual(
			[
				'band_confirmations',
				'band_declines',
				'band_forms',
				'band_history',
				'band_kind_defaults',
				'band_mail',
				'band_members',
				'band_offers',
				'band_playlists',
				'band_positions',
				'band_prep',
				'band_rehearsal_answers',
				'band_rehearsal_items',
				'band_rehearsals',
				'band_services',
				'band_setlist',
				'band_singer_keys',
				'band_skills',
				'band_slots',
				'band_swaps',
				'band_templates'
			].sort()
		);
	});

	it('allows one live seat per service, position and seat, and one live confirmation', () => {
		const db = memoryD1();
		const at = '2026-12-01T00:00:00.000Z';
		const seat = () =>
			db.raw
				.prepare(
					`INSERT INTO band_slots (service_key, position_id, seat, updated_at, updated_by)
					 VALUES ('s:cont', 'keys', 1, ?, 'Pat')`
				)
				.run(at);
		seat();
		expect(seat).toThrow();
		// An archived seat does not block a new one.
		db.raw.prepare(`UPDATE band_slots SET archived_at = ?`).run(at);
		expect(seat).not.toThrow();
		const conf = () =>
			db.raw
				.prepare(
					`INSERT INTO band_confirmations (service_key, rota, position_id, confirmed_at)
					 VALUES ('s:cont', 'Bailey', 'keys', ?)`
				)
				.run(at);
		conf();
		expect(conf).toThrow();
		const offer = () =>
			db.raw
				.prepare(`INSERT INTO band_offers (slot_id, rota, offered_at) VALUES (1, 'Bailey', ?)`)
				.run(at);
		offer();
		expect(offer).toThrow();
	});
});

describe('members', () => {
	it('adds, archives and revives, guarded by what the caller saw', async () => {
		const e = await ready();
		expect(
			await setBandMember(e.DB, { rota: 'Bailey', on: true, expected: false, by: 'Pat' })
		).toEqual({ ok: true, changed: true });
		expect((await listBandMembers(e.DB)).map((m) => m.rota)).toEqual(['Bailey']);
		// A stale add (the caller still thinks Bailey is off) changes nothing.
		expect(
			await setBandMember(e.DB, { rota: 'Bailey', on: true, expected: false, by: 'Pat' })
		).toEqual({ ok: false, reason: 'stale', now: true });
		expect(
			await setBandMember(e.DB, { rota: 'Bailey', on: false, expected: true, by: 'Pat' })
		).toEqual({ ok: true, changed: true });
		expect(await listBandMembers(e.DB)).toEqual([]);
		// The row is kept, archived.
		const rows = (await readBand(e.DB)).memberRows;
		expect(rows.get('Bailey')).toBeTruthy();
		expect(
			await setBandMember(e.DB, { rota: 'Bailey', on: true, expected: false, by: 'Pat' })
		).toEqual({ ok: true, changed: true });
		expect((await readBand(e.DB)).members.has('Bailey')).toBe(true);
	});

	it('only a Roster person can be added, and the audit row carries no email', async () => {
		const e = await ready();
		expect(
			await setBandMember(e.DB, { rota: 'Nobody', on: true, expected: false, by: 'Pat' })
		).toEqual({ ok: false, reason: 'not-roster' });
		await setBandMember(e.DB, { rota: 'Bailey', on: true, expected: false, by: 'Pat' });
		const a = e.DB.raw
			.prepare(`SELECT detail FROM audit WHERE action = 'band-member-add'`)
			.all() as { detail: string }[];
		expect(a).toHaveLength(1);
		expect(a[0].detail).not.toMatch(/@/);
	});
});

describe('positions and templates', () => {
	it('use the code defaults while the tables are empty', async () => {
		const db = memoryD1();
		expect((await listPositions(db)).map((p) => p.id)).toEqual(DEFAULT_POSITIONS.map((p) => p.id));
		expect(await listTemplate(db, 'cont')).toEqual([...DEFAULT_TEMPLATES.cont]);
		expect(await listTemplate(db, 'trad')).toEqual([]);
	});

	it('a stored row replaces the default of its id; archived ones drop out; new ones add', async () => {
		const db = memoryD1();
		const at = '2026-12-01T00:00:00.000Z';
		const put = db.raw.prepare(
			`INSERT INTO band_positions (id, name, kind, sort, archived_at, updated_at, updated_by)
			 VALUES (?, ?, ?, ?, ?, ?, 'Pat')`
		);
		put.run('keys', 'Keys', 'instrument', 5, null, at);
		put.run('organ', 'Organ', 'instrument', 90, at, at);
		put.run('flute', 'Flute', 'instrument', 110, null, at);
		const list = await listPositions(db);
		expect(list[0]).toMatchObject({ id: 'keys', name: 'Keys' });
		expect(list.some((p) => p.id === 'organ')).toBe(false);
		expect(list[list.length - 1]).toMatchObject({ id: 'flute' });
		db.raw
			.prepare(
				`INSERT INTO band_templates (kind, position_id, needed, optional, updated_at, updated_by)
				 VALUES ('trad', 'organ', 1, 0, ?, 'Pat')`
			)
			.run(at);
		expect(await listTemplate(db, 'trad')).toEqual([
			{ positionId: 'organ', needed: 1, optional: false }
		]);
	});
});

describe('the overlay and the switch', () => {
	it('is off by default and the mirror carries no band flag', async () => {
		expect(bandOn(HUB_SETTINGS_DEFAULTS)).toBe(false);
		const e = await ready(false);
		await setBandMember(e.DB, { rota: 'Bailey', on: true, expected: false, by: 'Pat' });
		await refreshMirror(e, { force: true });
		expect((await listPeople(e.DB)).some((p) => p.bandRota)).toBe(false);
	});

	it('with the switch on, live members carry bandRota in the mirror and it follows changes', async () => {
		const e = await ready();
		await setBandMember(e.DB, { rota: 'Bailey', on: true, expected: false, by: 'Pat' });
		await refreshMirror(e);
		let sam = (await listPeople(e.DB)).find((p) => p.rota === 'Bailey');
		expect(sam?.bandRota).toBe(true);
		expect((await listPeople(e.DB)).filter((p) => p.bandRota)).toHaveLength(1);
		await setBandMember(e.DB, { rota: 'Bailey', on: false, expected: true, by: 'Pat' });
		await refreshMirror(e);
		sam = (await listPeople(e.DB)).find((p) => p.rota === 'Bailey');
		expect(sam?.bandRota).toBeUndefined();
	});
});

describe('signing in as a band-only person', () => {
	it('is a volunteer of the worship team, lands on /worship-team, and has no AV team role', async () => {
		const e = await ready();
		const before = await accessByEmail(e.DB, 'bailey.band@example.com', '');
		// Not on any rota yet: no sign-in.
		expect(before === null || before.role === 'guest').toBe(true);
		await setBandMember(e.DB, { rota: 'Bailey', on: true, expected: false, by: 'Pat' });
		await refreshMirror(e);
		const a = await accessByEmail(e.DB, 'bailey.band@example.com', '');
		expect(a).not.toBeNull();
		expect(a?.role).toBe('volunteer');
		expect(a?.roles).toContain('worship:member');
		expect(a?.roles).not.toContain('av:member');
		expect(a?.roles.some((r) => r.startsWith('creative:'))).toBe(false);
		expect(landingFor(a!)).toBe('/worship-team');
		expect(can(a!.roles, 'worship.enter')).toBe(true);
		expect(can(a!.roles, 'band.read')).toBe(true);
		expect(can(a!.roles, 'band.manage')).toBe(false);
		expect(can(a!.roles, 'band.people')).toBe(false);
		// Not an AV leader or lead of any team.
		expect(mayLead(a!.roles, 'worship')).toBe(false);
	});

	it('with the switch off the same person gets nothing from the band', async () => {
		const e = await ready(false);
		await setBandMember(e.DB, { rota: 'Bailey', on: true, expected: false, by: 'Pat' });
		await refreshMirror(e, { force: true });
		const a = await accessByEmail(e.DB, 'bailey.band@example.com', '');
		expect(a?.roles ?? []).not.toContain('worship:member');
	});

	it('the worship lead leads the worship team', () => {
		expect(mayLead(['guest', 'worship:lead'], 'worship')).toBe(true);
		expect(mayLead(['admin'], 'worship')).toBe(true);
		expect(can(['worship:lead'], 'band.manage')).toBe(true);
		expect(can(['worship:lead'], 'band.people')).toBe(true);
		expect(can(['worship:lead'], 'band.enquiries')).toBe(true);
		expect(can(['coordinator'], 'band.manage')).toBe(false);
	});
});

describe('one writer', () => {
	it('only band-rota.ts, band-member.ts, band-setlist.ts, band-rehearsal.ts and band-mail.ts (and the migration and specs) names band_ tables', () => {
		const hits: string[] = [];
		const walk = (dir: string) => {
			for (const e of readdirSync(dir, { withFileTypes: true })) {
				const p = join(dir, e.name);
				if (e.isDirectory()) walk(p);
				else if (
					/\.(ts|svelte)$/.test(e.name) &&
					/\b(FROM|INTO|UPDATE|JOIN|TABLE)\s+band_[a-z_]+/i.test(readFileSync(p, 'utf8'))
				)
					hits.push(p.replaceAll('\\', '/'));
			}
		};
		walk('src');
		expect(hits.sort()).toEqual([
			'src/lib/server/band-desk.spec.ts',
			'src/lib/server/band-mail.spec.ts',
			'src/lib/server/band-mail.ts',
			'src/lib/server/band-member.ts',
			'src/lib/server/band-rehearsal.ts',
			'src/lib/server/band-rota.spec.ts',
			'src/lib/server/band-rota.ts',
			'src/lib/server/band-setlist.ts'
		]);
	});
});
