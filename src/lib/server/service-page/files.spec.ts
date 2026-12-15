// The Notes and files part over the real migrations (node:sqlite): each part is missing from the
// data without its capability, empty parts are not there, a leader writes only their own team's
// note, and a note and a call time never undo each other. Placeholder names and files only.
import { describe, expect, it } from 'vitest';
import fixture from '../../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { cleanNote, filesEmpty, NOTE_MAX } from '#lib/service-files.js';
import type { Snapshot } from '#lib/rota-types.js';
import { serviceKey } from '#lib/band.js';
import { ensureBandServices, setBandMember } from '../band-rota';
import { setPlaylist } from '../band-setlist';
import { memoryD1 } from '../d1-sqlite.testutil';
import { servicesInRange } from '../db';
import { saveHubSettings } from '../hub-settings';
import { saveNeed } from '../prep';
import { seedRota } from '../rota-seed.testutil';
import { setCallTime, setNote } from '../service-notes';
import { uploadWorshipDoc } from '../worship-docs';
import type { ServiceDay, ServiceViewer } from './context';
import { filesPart } from './files';
import { applyNote } from './files-actions';

const SUNDAY = '2026-12-06';
const TODAY = '2026-11-30';
const PDF = new TextEncoder().encode('%PDF-1.4 placeholder');

function memoryR2() {
	const store = new Map<string, Uint8Array>();
	return {
		async put(key: string, bytes: Uint8Array) {
			store.set(key, bytes);
			return {};
		},
		async get(key: string) {
			const v = store.get(key);
			return v ? { arrayBuffer: async () => v.slice().buffer, body: v } : null;
		}
	} as unknown as R2Bucket;
}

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

async function fill(db: ReturnType<typeof memoryD1>) {
	await uploadWorshipDoc(
		db,
		memoryR2(),
		{
			fileName: 'Placeholder-order.pdf',
			bytes: PDF,
			sunday: SUNDAY,
			service: 'Contemporary',
			kind: 'order'
		},
		'Pat'
	);
	await db
		.prepare(
			`INSERT INTO shoots (id, date, start, title, place, kind, needs, brief, status, created_by, created_at, updated_at)
			 VALUES ('s1', ?, '18:00', 'Choir night', 'Hall', 'photo', 2, '', 'open', 'Pat', ?2, ?2)`
		)
		.bind(SUNDAY, '2026-11-01T00:00:00Z')
		.run();
	const n = await saveNeed(db, '', { sunday: SUNDAY, what: 'Slides', from: 'Preacher' }, 'Pat');
	if (!n.ok) throw new Error('need failed');
	const key = serviceKey(SUNDAY, 'cont');
	await setPlaylist(db, {
		serviceKey: key,
		url: 'https://open.spotify.com/playlist/abc123',
		by: 'Pat'
	});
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
	return filesPart(db, viewer(roles), day);
}

describe('note words', () => {
	it('keeps line breaks, drops control characters, refuses too long', () => {
		expect(cleanNote('  Set up early\r\nBring the cable\u0007  ')).toBe(
			'Set up early\nBring the cable'
		);
		expect(cleanNote('a\n\n\n\nb')).toBe('a\n\nb');
		expect(cleanNote('')).toBe('');
		expect(cleanNote('x'.repeat(NOTE_MAX))).not.toBeNull();
		expect(cleanNote('x'.repeat(NOTE_MAX + 1))).toBeNull();
	});
});

describe('the Notes and files part', () => {
	it('leaves out of the data what the viewer may not see', async () => {
		const db = await ready();
		await fill(db);
		const creative = await part(db, ['creative:member']);
		expect(creative.docs).toBeNull();
		expect(creative.readings).toEqual([]);
		expect(creative.orderCame).toBe(true); // that an order exists, never the file
		expect(creative.playlists).toEqual([]);
		expect(creative.prep).toBeNull();
		expect(creative.canAddFile).toBe(false);
		expect(creative.shoots?.map((s) => s.title)).toEqual(['Choir night']);

		const av = await part(db, ['volunteer', 'av:member']);
		expect(av.shoots).toBeNull();
		expect(av.prep).toBeNull();
		expect(av.docs?.files.Contemporary).toHaveLength(1);

		const band = await part(db, ['worship:member']);
		expect(band.playlists.map((p) => p.url)).toEqual(['https://open.spotify.com/playlist/abc123']);
		expect(band.shoots).toBeNull();

		const lead = await part(db, ['coordinator', 'admin']);
		expect(lead.prep?.map((n) => n.what)).toEqual(['Slides']);
		expect(lead.canAddFile).toBe(true);
		expect(lead.shoots).not.toBeNull();
	});

	it('draws nothing for a date with nothing, and the playlist only with the band switch', async () => {
		const db = await ready();
		const none = await part(db, ['volunteer'], '2027-03-07');
		expect(none.notes).toEqual([]);
		expect(none.shoots).toBeNull();
		expect(filesEmpty({ ...none, canAddFile: false })).toBe(true);
		await fill(db);
		await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, bandRota: false }, 'test', 'Pat');
		expect((await part(db, ['worship:member'])).playlists).toEqual([]);
	});

	it('an empty shoots list is an empty list for Creative, and prep is empty without needs', async () => {
		const db = await ready();
		const c = await part(db, ['creative:lead']);
		expect(c.shoots).toEqual([]);
		expect(c.prep).toEqual([]);
	});

	it('shows a team its note, and an empty form only to its own leader', async () => {
		const db = await ready();
		const row = (await servicesInRange(db, SUNDAY, SUNDAY))[0];
		await setNote(db, {
			serviceId: row.id,
			team: 'creative',
			note: 'Bring the long lens',
			version: 0,
			by: 'Pat'
		});
		const guest = await part(db, ['volunteer']);
		expect(guest.notes.map((n) => [n.team, n.note, n.edit])).toEqual([
			['creative', 'Bring the long lens', null]
		]);
		const lead = await part(db, ['creative:lead']);
		const creative = lead.notes.find((n) => n.team === 'creative')!;
		expect(lead.notes[0].team).toBe('creative'); // yours first
		expect(creative.edit).toMatchObject({ team: 'creative', version: 1 });
		expect(lead.notes.find((n) => n.team === 'av')).toBeUndefined();
	});
});

describe('the note write', () => {
	it('lets a leader write only their own team, and the team is read from roles', async () => {
		const db = await ready();
		const id = (await servicesInRange(db, SUNDAY, SUNDAY))[0].id;
		const input = { serviceId: id, note: 'Doors at eight', version: 0 };
		expect(await applyNote(db, ['creative:lead'], 'Pat', { team: 'av', ...input })).toMatchObject({
			ok: false,
			status: 404
		});
		expect(
			await applyNote(db, ['creative:lead'], 'Pat', { team: 'worship', ...input })
		).toMatchObject({
			ok: false,
			status: 404
		});
		expect(await applyNote(db, ['volunteer'], 'Pat', { team: 'creative', ...input })).toMatchObject(
			{
				ok: false,
				status: 404
			}
		);
		expect(
			await applyNote(db, ['creative:lead'], 'Pat', { team: 'creative', ...input })
		).toMatchObject({
			ok: true
		});
		expect(
			await applyNote(db, ['worship:lead'], 'Pat', { team: 'worship', ...input })
		).toMatchObject({
			ok: true
		});
		const rows = await db
			.prepare(`SELECT team FROM service_notes ORDER BY team`)
			.all<{ team: string }>();
		expect(rows.results.map((r) => r.team)).toEqual(['creative', 'worship']);
	});

	it('a stale version changes nothing, and a too long note is refused', async () => {
		const db = await ready();
		const id = (await servicesInRange(db, SUNDAY, SUNDAY))[0].id;
		const w = (note: string, version: number) =>
			applyNote(db, ['coordinator'], 'Pat', { team: 'av', serviceId: id, note, version });
		expect(await w('First', 0)).toMatchObject({ ok: true });
		expect(await w('Second', 0)).toMatchObject({ ok: false, status: 409 });
		expect(await w('Third', 1)).toMatchObject({ ok: true });
		expect(await w('x'.repeat(NOTE_MAX + 1), 2)).toMatchObject({ ok: false, status: 400 });
		const r = await db
			.prepare(`SELECT note, version FROM service_notes`)
			.first<{ note: string; version: number }>();
		expect(r).toEqual({ note: 'Third', version: 2 });
	});

	it('a note and a call time never undo each other', async () => {
		const db = await ready();
		const id = (await servicesInRange(db, SUNDAY, SUNDAY))[0].id;
		await setCallTime(db, { serviceId: id, team: 'av', time: '8:15', version: 0, by: 'Pat' });
		await setNote(db, { serviceId: id, team: 'av', note: 'Early start', version: 1, by: 'Pat' });
		await setCallTime(db, { serviceId: id, team: 'av', time: '8:30', version: 2, by: 'Pat' });
		const r = await db
			.prepare(`SELECT note, call_time, version FROM service_notes`)
			.first<{ note: string; call_time: string; version: number }>();
		expect(r).toEqual({ note: 'Early start', call_time: '08:30', version: 3 });
	});
});
