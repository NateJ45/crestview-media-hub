// The service page's Order part over the real migrations (node:sqlite): the same run of service
// the old order page reads, cut to what each viewer may read. Placeholder names only.
import { describe, expect, it } from 'vitest';
import fixture from '../../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import type { Snapshot } from '#lib/rota-types.js';
import { serviceKey } from '#lib/band.js';
import { ensureBandServices, setBandMember } from '../band-rota';
import { listSetlist, listSetlistMany, saveSetlistRow, setSingerKey } from '../band-setlist';
import { memoryD1 } from '../d1-sqlite.testutil';
import { servicesInRange } from '../db';
import { SAMPLE_ORDER, docx } from '../docx.testutil';
import { saveHubSettings } from '../hub-settings';
import { seedRota } from '../rota-seed.testutil';
import { loadOrder, type OrderPageData } from '../team-order';
import { loadThisSunday } from '../team-sundays';
import { importDoc } from '../worship-docs';
import type { ServiceDay, ServiceViewer } from './context';
import { orderPart, trimOrder } from './order';

const SUNDAY = '2026-12-06';
const TODAY = '2026-11-30';
const bucket = () => ({ put: async () => ({}), get: async () => null }) as unknown as R2Bucket;

async function ready() {
	const s = structuredClone(fixture) as Snapshot;
	// A last name on a rota name: the Order tab shows first names only.
	s.services.find((x) => x.id === SUNDAY)!.slots.tradSound = 'Jordan Rivera';
	s.people.push({
		...s.people[0],
		rota: 'Jordan Rivera',
		full: 'Jordan Rivera',
		status: 'On rota'
	});
	const db = memoryD1();
	await seedRota(db, s);
	await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, bandRota: true }, 'test', 'Pat');
	await setBandMember(db, { rota: 'Sam', on: true, expected: false, by: 'Pat' });
	await ensureBandServices(db, '2026-11-20', '2027-01-31', 'Pat');
	const cont = serviceKey(SUNDAY, 'cont');
	const a = await saveSetlistRow(db, {
		serviceKey: cont,
		title: 'Placeholder Song',
		songKey: 'G',
		bpm: '72',
		chartUrl: 'https://example.com/chart',
		recordingUrl: '',
		origKey: 'A',
		notes: 'Verse, chorus, bridge',
		by: 'Pat'
	});
	await setSingerKey(db, {
		setlistId: (a as { id: number }).id,
		rota: 'Sam',
		songKey: 'E',
		by: 'Sam'
	});
	await importDoc(db, bucket(), {
		messageId: 'm-order',
		receivedAt: '2026-11-18T18:13:10Z',
		subject: 'Worship',
		fileName: `${SUNDAY.slice(2)} 930 ORDER OF WORSHIP.docx`,
		data: Buffer.from(docx(SAMPLE_ORDER)).toString('base64')
	});
	return db;
}

const who = (roles: string[], rota: string, over: Partial<ServiceViewer> = {}): ServiceViewer => ({
	roles: roles as AnyRole[],
	rota,
	person: rota || 'guest:g1',
	acting: false,
	...over
});
const AV = who(['volunteer', 'av:member'], 'Lee');
const BAND = who(['guest', 'worship:member'], '');
const CREATIVE = who(['guest', 'creative:member'], '');

async function part(db: ReturnType<typeof memoryD1>, v: ServiceViewer, date = SUNDAY) {
	const rows = await servicesInRange(db, date, date);
	const day: ServiceDay = { date, today: TODAY, rows, team: 'av' };
	return orderPart(db, v, day);
}

const cuesOf = (o: OrderPageData) =>
	[...Object.values(o.usual), ...Object.values(o.week).map((w) => w!.order)].flatMap((x) =>
		x.sections.flatMap((s) => s.items.flatMap((i) => Object.keys(i.cues)))
	);

describe('the Order tab and the old order page', () => {
	it('show the same run of service for the same date and person', async () => {
		const db = await ready();
		const p = (await part(db, AV))!;
		const t = await loadThisSunday(db, 'Lee', SUNDAY);
		const old = await loadOrder(db, 'Lee', TODAY, { ...t, date: SUNDAY });
		expect(p.booth).toBe(true);
		expect(old.week.Traditional).toBeDefined();
		for (const k of [
			'date',
			'served',
			'mine',
			'usual',
			'week',
			'docs',
			'blocking',
			'unread',
			'changed',
			'special',
			'regular'
		] as const)
			expect(p.order[k], k).toEqual(old[k]);
		expect(cuesOf(p.order).length).toBeGreaterThan(0);
	});

	it('reads one date only, and is not drawn for a date with no service', async () => {
		const db = await ready();
		expect((await loadThisSunday(db, 'Lee', SUNDAY, { exact: true })).date).toBe(SUNDAY);
		expect((await loadThisSunday(db, 'Lee', '2026-12-07', { exact: true })).date).toBeNull();
		expect(await part(db, AV, '2026-12-07')).toBeNull();
	});

	it('names people by first name, never a last name', async () => {
		const db = await ready();
		const p = (await part(db, AV))!;
		const names = Object.values(p.order.teams).flatMap((t) => (t ?? []).map((m) => m.name));
		expect(names).toContain('Jordan');
		expect(JSON.stringify(p.order)).not.toContain('Rivera');
	});
});

describe('what each viewer may read', () => {
	it('gives a worship person no booth cues, nothing marked as theirs, and the files', async () => {
		const db = await ready();
		const p = (await part(db, BAND))!;
		expect(p.booth).toBe(false);
		expect(cuesOf(p.order)).toEqual([]);
		expect(p.order.served).toEqual([]);
		expect(p.order.mine).toEqual([]);
		expect(
			Object.values(p.order.teams)
				.flat()
				.some((m) => m?.you)
		).toBe(false);
		expect(p.order.docs.Traditional.length).toBeGreaterThan(0);
	});

	it('gives a Creative person the run of service but no file and no cues', async () => {
		const db = await ready();
		const p = (await part(db, CREATIVE))!;
		expect(cuesOf(p.order)).toEqual([]);
		expect(p.order.docs).toEqual({ Traditional: [], Contemporary: [] });
		expect(p.order.blocking).toBeNull();
		const items = Object.values(p.order.week).flatMap((w) =>
			w!.order.sections.flatMap((s) => s.items)
		);
		expect(items.length).toBeGreaterThan(0);
		expect(items.some((i) => i.words || i.chart)).toBe(false);
	});

	it('keeps a guardian on the child cues and never the Word file', async () => {
		const db = await ready();
		const p = (await part(db, who(['volunteer', 'acting'], 'Lee', { acting: true })))!;
		expect(p.booth).toBe(true);
		expect(p.order.blocking).toBeNull();
		expect(cuesOf(p.order).length).toBeGreaterThan(0);
	});

	it('trims by capability and keeps every state the page says in words', () => {
		const states = {
			date: SUNDAY,
			teams: { Traditional: null, Contemporary: null },
			served: [],
			mine: [],
			usual: {
				Traditional: { service: 'Traditional', jobs: [], sections: [] },
				Contemporary: { service: 'Contemporary', jobs: [], sections: [] }
			},
			week: {
				Traditional: {
					order: { service: 'Traditional', jobs: [], sections: [] },
					receivedAt: '2026-11-18T18:13:10Z',
					header: [],
					unplaced: 2,
					byAi: true,
					from: 'document'
				}
			},
			docs: { Traditional: [], Contemporary: [] },
			hub: {},
			blocking: null,
			unread: ['Contemporary'],
			changed: { Traditional: { note: 'Changed: Welcome moved up', at: '2026-11-20' } },
			special: null,
			regular: null
		} as unknown as OrderPageData;
		const out = trimOrder(states, { booth: false, files: false, acting: false });
		expect(out.week.Traditional).toMatchObject({ unplaced: 2, byAi: true });
		expect(out.unread).toEqual(['Contemporary']);
		expect(out.changed.Traditional?.note).toBe('Changed: Welcome moved up');
	});
});

describe('the songs', () => {
	it('gives the band tempo, links, notes and keys, and a Creative person titles and keys only', async () => {
		const db = await ready();
		const band = (await part(db, who(['guest', 'worship:member'], 'Sam')))!;
		expect(band.songs).toBe(true);
		const song = band.setlists[0].songs[0];
		expect(song).toMatchObject({ title: 'Placeholder Song', songKey: 'G' });
		expect(song.detail).toMatchObject({
			bpm: 72,
			chartUrl: 'https://example.com/chart',
			notes: 'Verse, chorus, bridge',
			myKey: 'E'
		});
		const creative = (await part(db, CREATIVE))!;
		expect(creative.setlists[0].songs[0]).toEqual({
			id: song.id,
			title: 'Placeholder Song',
			songKey: 'G',
			detail: null
		});
	});

	it('offers an AV volunteer no songs reading, and nothing while the band switch is off', async () => {
		const db = await ready();
		const av = (await part(db, AV))!;
		expect(av.songs).toBe(false);
		expect(av.setlists).toEqual([]);
		await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, bandRota: false }, 'test', 'Pat');
		expect((await part(db, BAND))!.setlists).toEqual([]);
	});

	it('reads several services in two reads and agrees with one at a time', async () => {
		const db = await ready();
		const keys = [serviceKey(SUNDAY, 'cont'), serviceKey(SUNDAY, 'trad'), 'nope'];
		const many = await listSetlistMany(db, keys, 'Sam');
		expect([...many.keys()]).toEqual(keys);
		for (const k of keys) expect(many.get(k)).toEqual(await listSetlist(db, k, 'Sam'));
		expect(many.get(keys[0])).toHaveLength(1);
		expect(many.get('nope')).toEqual([]);
		expect((await listSetlistMany(db, [])).size).toBe(0);
	});
});
