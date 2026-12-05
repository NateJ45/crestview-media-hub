// Shot spots over the real migrations (node:sqlite). Placeholder rooms, spots and pictures only.
import { beforeEach, describe, expect, it } from 'vitest';
import type { MapBox, MapInput } from '#lib/gear-map.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { saveMap } from './gear-maps';
import {
	chosenSpots,
	getShotMap,
	listShotMaps,
	samplePhotos,
	samplePicker,
	saveShotMap,
	setShootSpots,
	spotsForShoots
} from './shot-spots';

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

const now = '2026-12-01T10:00:00.000Z';
async function picture(id: string, ready = true) {
	await db
		.prepare(
			`INSERT INTO media (id, name, alt, mime, width, height, sizes, bytes, release_on_file, release_by, release_at, created_at, created_by, updated_at, updated_by)
			 VALUES (?, ?, 'A wide view of the front', 'image/jpeg', 800, 600, '[400,800]', 1000, ?, ?, ?, ?, 'Import', ?, 'Import')`
		)
		.bind(id, `${id}.jpg`, ready ? 1 : 0, ready ? 'Pat' : '', ready ? now : null, now, now)
		.run();
}
async function shoot(id: string, status = 'open') {
	await db
		.prepare(
			`INSERT INTO shoots (id, date, start, title, kind, needs, status, created_by, created_at, updated_at)
			 VALUES (?, '2030-01-06', '09:00', 'Sunday pictures', 'photo', 1, ?, 'Pat', ?, ?)`
		)
		.bind(id, status, now, now)
		.run();
}
const box = (id: string, x: number, label: string): MapBox => ({
	id,
	gearId: '',
	label,
	x,
	y: 40,
	w: 160,
	h: 80,
	status: 'installed'
});
const input = (over: Partial<MapInput> = {}): MapInput => ({
	name: 'Spots in the main room',
	room: 'Main Sanctuary',
	width: 1200,
	height: 800,
	boxes: [
		box('spotaaa', 40, 'Back left'),
		box('spotbbb', 400, 'Side aisle'),
		box('keepaaa', 800, 'Front')
	],
	lines: [],
	...over
});
const spots = {
	spotaaa: {
		type: 'spot',
		job: 'photo',
		lens: '24-105 at 70',
		light: '',
		note: '',
		samples: [],
		tags: ['baptism']
	},
	spotbbb: {
		type: 'spot',
		job: 'video',
		lens: '',
		light: 'Window behind',
		note: '',
		samples: [],
		tags: []
	},
	keepaaa: { type: 'keep-clear', note: 'Communion route' }
};

async function addMap() {
	const r = await saveShotMap(db, 'Pat', '', input(), spots, '');
	if (!r.ok) throw new Error(JSON.stringify(r));
	return r;
}

describe('shots maps', () => {
	it('saves a shots map with its spot details and reads them back', async () => {
		const { id } = await addMap();
		const map = await getShotMap(db, id);
		expect(map?.boxes.map((b) => b.label)).toEqual(['Back left', 'Side aisle', 'Front']);
		expect(map?.spots.spotaaa).toMatchObject({
			type: 'spot',
			job: 'photo',
			lens: '24-105 at 70',
			tags: ['baptism']
		});
		expect(map?.spots.keepaaa).toMatchObject({
			type: 'keep-clear',
			note: 'Communion route',
			samples: [],
			tags: []
		});
		expect((await listShotMaps(db)).map((m) => m.id)).toEqual([id]);
	});

	it('keeps signal maps and shots maps apart', async () => {
		const signal = await saveMap(
			db,
			'Pat',
			'',
			{ ...input(), boxes: [box('sigaaa', 40, 'Desk')] },
			''
		);
		if (!signal.ok) throw new Error('signal');
		// One room may have one map of each kind.
		const shots = await addMap();
		expect(await getShotMap(db, signal.id)).toBeNull();
		expect((await listShotMaps(db)).map((m) => m.id)).toEqual([shots.id]);
		// Saving a signal map through the shots path is refused.
		expect(await saveShotMap(db, 'Pat', signal.id, input(), {}, 'x')).toEqual({
			ok: false,
			missing: true
		});
	});

	it('refuses a keep-clear area with no reason, and says which box', async () => {
		const r = await saveShotMap(
			db,
			'Pat',
			'',
			input(),
			{ ...spots, keepaaa: { type: 'keep-clear', note: '' } },
			''
		);
		expect(r.ok).toBe(false);
		if (!r.ok && 'spotProblems' in r)
			expect(Object.keys(r.spotProblems ?? {})).toEqual(['keepaaa']);
	});

	it('takes only public-ready sample pictures', async () => {
		await picture('spot-ready');
		await picture('spot-unreleased', false);
		const bad = await saveShotMap(
			db,
			'Pat',
			'',
			input(),
			{ ...spots, spotaaa: { ...spots.spotaaa, samples: ['spot-unreleased'] } },
			''
		);
		expect(bad.ok).toBe(false);
		const good = await saveShotMap(
			db,
			'Pat',
			'',
			input(),
			{ ...spots, spotaaa: { ...spots.spotaaa, samples: ['media:spot-ready'] } },
			''
		);
		expect(good.ok).toBe(true);
		if (!good.ok) return;
		expect((await getShotMap(db, good.id))?.spots.spotaaa.samples).toEqual(['spot-ready']);
		expect(Object.keys(await samplePhotos(db, ['spot-ready', 'spot-unreleased']))).toEqual([
			'spot-ready'
		]);
		expect((await samplePicker(db)).map((p) => p.id)).toEqual(['spot-ready']);
	});

	it('guards a save with the copy the editor loaded', async () => {
		const { id, updatedAt } = await addMap();
		const again = await saveShotMap(
			db,
			'Pat',
			id,
			input({ name: 'Renamed' }),
			spots,
			updatedAt,
			new Date('2026-12-02')
		);
		expect(again.ok).toBe(true);
		expect(await saveShotMap(db, 'Sam', id, input(), spots, updatedAt)).toEqual({
			ok: false,
			stale: true
		});
	});

	it('writes audit rows with ids and counts only', async () => {
		const { id } = await addMap();
		const row = await db
			.prepare(`SELECT detail FROM audit WHERE action = 'shots.map.spots'`)
			.first<{ detail: string }>();
		expect(JSON.parse(row?.detail ?? '{}')).toEqual({ id, spots: 2, keepClear: 1 });
	});
});

describe('spots on shoots', () => {
	it('sets, reads and archives the spots for a shoot', async () => {
		const { id } = await addMap();
		await shoot('shootaaa');
		expect(await setShootSpots(db, 'Pat', 'shootaaa', id, ['spotaaa', 'spotbbb'])).toEqual({
			ok: true,
			count: 2
		});
		expect((await chosenSpots(db, 'shootaaa', id)).sort()).toEqual(['spotaaa', 'spotbbb']);
		const by = await spotsForShoots(db, ['shootaaa', 'nobody']);
		expect(by.shootaaa.spots.map((s) => s.name)).toEqual(['Back left', 'Side aisle']);
		expect(by.nobody).toBeUndefined();
		// Taking one off archives it; nothing is deleted.
		await setShootSpots(db, 'Pat', 'shootaaa', id, ['spotbbb']);
		expect(await chosenSpots(db, 'shootaaa', id)).toEqual(['spotbbb']);
		const rows = await db.prepare(`SELECT COUNT(*) AS n FROM shoot_spots`).first<{ n: number }>();
		expect(rows?.n).toBe(2);
	});

	it('never picks a keep-clear area, a spot from another map, or a closed shoot', async () => {
		const { id } = await addMap();
		await shoot('shootaaa');
		await shoot('shootdone', 'done');
		expect(await setShootSpots(db, 'Pat', 'shootaaa', id, ['keepaaa'])).toEqual({
			ok: false,
			reason: 'spot'
		});
		expect(await setShootSpots(db, 'Pat', 'shootaaa', id, ['elsewhere'])).toEqual({
			ok: false,
			reason: 'spot'
		});
		expect(await setShootSpots(db, 'Pat', 'shootdone', id, ['spotaaa'])).toEqual({
			ok: false,
			reason: 'shoot'
		});
		expect(await setShootSpots(db, 'Pat', 'shootaaa', 'zzzzzz', ['spotaaa'])).toEqual({
			ok: false,
			reason: 'map'
		});
	});

	it('drops a spot from "Where to stand" once it is taken off the map', async () => {
		const { id, updatedAt } = await addMap();
		await shoot('shootaaa');
		await setShootSpots(db, 'Pat', 'shootaaa', id, ['spotaaa']);
		const fewer = input({ boxes: [box('spotbbb', 400, 'Side aisle')] });
		const r = await saveShotMap(db, 'Pat', id, fewer, {}, updatedAt, new Date('2026-12-02'));
		expect(r.ok).toBe(true);
		expect(await spotsForShoots(db, ['shootaaa'])).toEqual({});
	});
});
