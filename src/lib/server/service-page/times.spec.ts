// The Times part and its call time write over the real migrations (node:sqlite): the guarded write,
// a leader of another team refused, the band's call time read from its own table, and a date whose
// times were changed. Placeholder names only.
import { afterEach, describe, expect, it } from 'vitest';
import fixture from '../../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import { DEFAULT_CATALOG, setCatalog } from '#lib/catalog.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { serviceKey } from '#lib/band.js';
import { callTimeValue, callTimeWords, cleanCallTime } from '#lib/service-times.js';
import type { Snapshot } from '#lib/rota-types.js';
import { ensureBandServices, listBandServices, setBandMember, setBandService } from '../band-rota';
import { saveRehearsal } from '../band-rehearsal';
import { memoryD1 } from '../d1-sqlite.testutil';
import { servicesInRange } from '../db';
import { saveHubSettings } from '../hub-settings';
import { seedRota } from '../rota-seed.testutil';
import { setCallTime } from '../service-notes';
import type { ServiceDay, ServiceViewer } from './context';
import { applyCallTime } from './times-actions';
import { timesPart } from './times';

const SUNDAY = '2026-12-06';
const TODAY = '2026-11-30';

async function ready(band = true) {
	const db = memoryD1();
	await seedRota(db, structuredClone(fixture) as Snapshot);
	if (band) {
		await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, bandRota: true }, 'test', 'Pat');
		await setBandMember(db, { rota: 'Sam', on: true, expected: false, by: 'Pat' });
		await ensureBandServices(db, '2026-11-20', '2027-01-31', 'Pat');
	}
	return db;
}

const viewer = (roles: AnyRole[]): ServiceViewer => ({
	roles,
	rota: 'Lee',
	person: 'Lee',
	acting: false
});

async function part(db: ReturnType<typeof memoryD1>, roles: AnyRole[], date = SUNDAY) {
	const rows = await servicesInRange(db, date, date);
	const day: ServiceDay = { date, today: TODAY, rows, team: 'av' };
	return timesPart(db, viewer(roles), day);
}

afterEach(() => setCatalog(null));

describe('call time words', () => {
	it('checks and says a time', () => {
		expect(cleanCallTime('8:15')).toBe('08:15');
		expect(cleanCallTime('8:15 pm')).toBe('20:15');
		expect(cleanCallTime('12:05 am')).toBe('00:05');
		expect(cleanCallTime('')).toBe('');
		for (const bad of ['25:00', '8:75', 'early', '13:00 pm', '0:30 am'])
			expect(cleanCallTime(bad)).toBeNull();
		expect(callTimeWords('20:15')).toBe('8:15 pm');
		expect(callTimeWords('Half an hour before')).toBe('Half an hour before');
		expect(callTimeValue('Half an hour before')).toBe('');
	});
});

describe('the Times part', () => {
	it('lists the services with their times and rooms, earliest first', async () => {
		const db = await ready();
		const t = await part(db, ['volunteer']);
		expect(t.services.length).toBeGreaterThanOrEqual(2);
		const times = t.services.map((s) => s.time);
		expect(times.slice(0, 2)).toEqual(['9:00 am', '11:00 am']);
		expect(t.services.every((s) => s.title && s.room)).toBe(true);
	});

	it('shows the date its own time when the date was changed, and only for that date', async () => {
		const db = await ready();
		const before = await part(db, ['volunteer']);
		setCatalog({
			...DEFAULT_CATALOG,
			dated: [{ date: SUNDAY, type: 'cont', field: 'time', value: '10:00' }]
		});
		const after = await part(db, ['volunteer']);
		const cont = (p: typeof before) => p.services.find((s) => s.title.startsWith('Contemporary'))!;
		expect(cont(before).time).not.toBe('10:00 am');
		expect(cont(after).time).toBe('10:00 am');
		const other = await part(db, ['volunteer'], '2026-12-13');
		expect(other.services.some((s) => s.time === '10:00 am')).toBe(false);
	});

	it('reads the band call time from its own table and the others from service_notes', async () => {
		const db = await ready();
		const band = (await listBandServices(db, SUNDAY, SUNDAY)).find((s) => s.kind === 'cont')!;
		await setBandService(db, {
			serviceKey: band.key,
			version: band.version,
			callTime: '08:00',
			by: 'Pat'
		});
		const r = await setCallTime(db, {
			serviceId: SUNDAY,
			team: 'av',
			time: '8:30',
			version: 0,
			by: 'Pat'
		});
		expect(r).toEqual({ ok: true, version: 1 });
		const t = await part(db, ['volunteer']);
		const row = (team: string) =>
			t.callTimes.find(
				(c) => c.team === team && c.label.startsWith(team === 'av' ? 'AV' : 'Band')
			)!;
		expect(row('av').words).toBe('8:30 am');
		expect(t.callTimes.find((c) => c.team === 'band')!.words).toBe('8:00 am');
		// The band's time was never copied into service_notes.
		const rows = db.raw.prepare(`SELECT team FROM service_notes`).all() as { team: string }[];
		expect(rows.map((x) => x.team)).toEqual(['av']);
		const creative = t.callTimes.find((c) => c.team === 'creative')!;
		expect(creative.words).toBe('');
	});

	it('gives an edit form only to the leader of that team', async () => {
		const db = await ready();
		const editable = async (roles: AnyRole[]) =>
			(await part(db, roles)).callTimes
				.filter((c) => c.edit)
				.map((c) => c.team)
				.sort();
		expect(await editable(['volunteer', 'av:member'])).toEqual([]);
		expect(await editable(['creative:lead'] as AnyRole[])).toEqual(['creative']);
		expect(await editable(['worship:lead'] as AnyRole[])).toEqual(['band']);
		expect(await editable(['admin'])).toEqual(['av', 'band', 'creative']);
	});

	it('leaves the rehearsal and run order out without band.read, and the band row out when the band is off', async () => {
		const db = await ready();
		const key = serviceKey(SUNDAY, 'cont');
		await saveRehearsal(db, {
			serviceKey: key,
			input: { date: '2026-12-04', time: '19:00', place: 'The sanctuary', note: '' },
			by: 'Pat'
		});
		const plain = await part(db, ['volunteer']);
		expect(plain.rehearsals).toEqual([]);
		const mem = await part(db, ['worship:member'] as AnyRole[]);
		expect(mem.rehearsals).toHaveLength(1);
		expect(mem.rehearsals[0].time).toBe('7:00 pm');
		const off = await ready(false);
		expect((await part(off, ['admin'])).callTimes.some((c) => c.team === 'band')).toBe(false);
	});

	it('is empty for a date with no service', async () => {
		const db = await ready();
		const t = await part(db, ['volunteer'], '2026-06-01');
		expect(t).toEqual({ services: [], rehearsals: [], callTimes: [] });
	});
});

describe('the call time write', () => {
	const key = serviceKey(SUNDAY, 'cont');

	it('is one guarded write: a stale version changes nothing', async () => {
		const db = await ready();
		const first = await setCallTime(db, {
			serviceId: SUNDAY,
			team: 'creative',
			time: '9:00',
			version: 0,
			by: 'Pat'
		});
		expect(first).toEqual({ ok: true, version: 1 });
		// Two people open the form at version 1; the first saves, the second is stale.
		const a = await setCallTime(db, {
			serviceId: SUNDAY,
			team: 'creative',
			time: '8:45',
			version: 1,
			by: 'Pat'
		});
		const b = await setCallTime(db, {
			serviceId: SUNDAY,
			team: 'creative',
			time: '8:00',
			version: 1,
			by: 'Jordan'
		});
		expect(a).toEqual({ ok: true, version: 2 });
		expect(b).toEqual({ ok: false, reason: 'stale' });
		// A second "first" write (version 0) over an existing row is stale too.
		const c = await setCallTime(db, {
			serviceId: SUNDAY,
			team: 'creative',
			time: '7:00',
			version: 0,
			by: 'Jordan'
		});
		expect(c).toEqual({ ok: false, reason: 'stale' });
		const row = db.raw.prepare(`SELECT call_time, version FROM service_notes`).get() as {
			call_time: string;
			version: number;
		};
		expect(row).toEqual({ call_time: '08:45', version: 2 });
	});

	it('refuses a time that is not a time, and a service that is not there', async () => {
		const db = await ready();
		expect(
			await setCallTime(db, { serviceId: SUNDAY, team: 'av', time: 'soon', version: 0, by: 'Pat' })
		).toEqual({ ok: false, reason: 'invalid' });
		expect(
			await setCallTime(db, { serviceId: 'nope', team: 'av', time: '8:00', version: 0, by: 'Pat' })
		).toEqual({ ok: false, reason: 'no-service' });
	});

	it('clears a time and leaves the note column alone', async () => {
		const db = await ready();
		await setCallTime(db, { serviceId: SUNDAY, team: 'av', time: '8:00', version: 0, by: 'Pat' });
		db.raw.prepare(`UPDATE service_notes SET note = 'Bring cables'`).run();
		await setCallTime(db, { serviceId: SUNDAY, team: 'av', time: '', version: 1, by: 'Pat' });
		const row = db.raw.prepare(`SELECT note, call_time FROM service_notes`).get() as {
			note: string;
			call_time: string;
		};
		expect(row).toEqual({ note: 'Bring cables', call_time: '' });
	});

	it('refuses a leader of another team as if the page were not there', async () => {
		const db = await ready();
		const input = { team: 'av' as const, serviceId: SUNDAY, time: '8:00', version: 0 };
		for (const roles of [
			['creative:lead'],
			['worship:lead'],
			['volunteer', 'av:member'],
			['pastor']
		] as AnyRole[][]) {
			const r = await applyCallTime(db, roles, 'Pat', input);
			expect(r).toMatchObject({ ok: false, status: 404 });
		}
		expect(
			await applyCallTime(db, ['creative:lead'] as AnyRole[], 'Pat', { ...input, team: 'creative' })
		).toMatchObject({ ok: true });
		expect(await applyCallTime(db, ['admin'], 'Pat', input)).toMatchObject({ ok: true });
		// A team name that is not one is refused too; the AV lead cannot write for the band.
		expect(
			await applyCallTime(db, ['lead'] as unknown as AnyRole[], 'Pat', {
				team: 'band',
				serviceKey: key,
				time: '8:00',
				version: 1
			})
		).toMatchObject({ ok: false, status: 404 });
		const rows = db.raw.prepare(`SELECT team FROM service_notes ORDER BY team`).all() as {
			team: string;
		}[];
		expect(rows.map((x) => x.team)).toEqual(['av', 'creative']);
	});

	it('writes the band time through its own table, on its own version', async () => {
		const db = await ready();
		const svc = (await listBandServices(db, SUNDAY, SUNDAY)).find((s) => s.key === key)!;
		const ok = await applyCallTime(db, ['worship:lead'] as AnyRole[], 'Pat', {
			team: 'band',
			serviceKey: key,
			time: '8:15 am',
			version: svc.version
		});
		expect(ok).toEqual({ ok: true, message: 'Saved.' });
		const stale = await applyCallTime(db, ['worship:lead'] as AnyRole[], 'Pat', {
			team: 'band',
			serviceKey: key,
			time: '9:00',
			version: svc.version
		});
		expect(stale).toMatchObject({ ok: false, status: 409 });
		const now = (await listBandServices(db, SUNDAY, SUNDAY)).find((s) => s.key === key)!;
		expect(now.callTime).toBe('08:15');
		expect(db.raw.prepare(`SELECT COUNT(*) AS n FROM service_notes`).get()).toEqual({ n: 0 });
		// Another team's leader cannot write it.
		expect(
			await applyCallTime(db, ['creative:lead'] as AnyRole[], 'Pat', {
				team: 'band',
				serviceKey: key,
				time: '7:00',
				version: now.version
			})
		).toMatchObject({ ok: false, status: 404 });
	});
});
