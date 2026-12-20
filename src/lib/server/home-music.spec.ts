// "Music, N files" on My Schedule (docs/FEATURE-RULES.md "Music files"): counted for the dates a
// person sings or plays, never from a draft, and nobody else is told there is any.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';
import { putOnChoir } from './choir';
import { servicesInRange } from './db';
import { homeMusic } from './home-music';
import { fakeBucket, fakePdf } from './music-files.testutil';
import { addMusicFile, musicPlace } from './music-store';
import { getServiceOrder } from './service-orders';
import { applyOrderAction } from './service-page/order-actions';

const SUNDAY = '2026-12-06';
const TODAY = '2026-12-01';
const NOW = new Date('2026-12-01T15:00:00Z');

let db: ReturnType<typeof memoryD1>;
const T = { date: SUNDAY, serviceId: '', service: 'Traditional' };

const press = async (i: object) => {
	const row = await getServiceOrder(db, T.serviceId, T.service);
	const r = await applyOrderAction(
		db,
		['worship:lead'],
		'Pat',
		{ version: row?.version ?? 0, ...T, ...i } as never,
		{ today: TODAY, now: NOW, person: 'Pat' }
	);
	if (!r.ok) throw new Error(r.message);
};

beforeEach(async () => {
	db = memoryD1();
	await seedRota(db, structuredClone(fixture) as Snapshot);
	T.serviceId = (await servicesInRange(db, SUNDAY, SUNDAY))[0].id;
	await press({ kind: 'start', source: 'usual' });
	const item = (await getServiceOrder(db, T.serviceId, T.service))!.items.find(
		(i) => i.kind === 'song'
	)!;
	const place = (await musicPlace(db, { ...T, itemId: item.id }))!;
	for (const name of ['one.pdf', 'two.pdf']) {
		const r = await addMusicFile(
			db,
			fakeBucket().bucket,
			place,
			{ label: 'chart', part: '', songKey: '', bytes: fakePdf(), name },
			'Pat'
		);
		if (!r.ok) throw new Error(r.message);
	}
	await putOnChoir(db, { person: 'Casey', salt: 's', by: 'Pat' });
});

describe('music on My Schedule', () => {
	it('says nothing while the order is a draft, then counts the files', async () => {
		expect(await homeMusic(db, 'Casey', TODAY)).toEqual({});
		await press({ kind: 'share' });
		expect(await homeMusic(db, 'Casey', TODAY)).toEqual({ [SUNDAY]: 2 });
	});
	it('tells nobody who is not singing or playing, and nothing about a date gone by', async () => {
		await press({ kind: 'share' });
		expect(await homeMusic(db, 'Taylor', TODAY)).toEqual({});
		expect(await homeMusic(db, '', TODAY)).toEqual({});
		expect(await homeMusic(db, 'Casey', '2026-12-07')).toEqual({});
	});
});
