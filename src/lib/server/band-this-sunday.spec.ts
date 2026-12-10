// The band's songs on AV's This Sunday page: off means nothing, no list means nothing, and what
// shows is titles and keys only. Placeholder names only.
import { describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { saveHubSettings } from './hub-settings';
import { seedRota } from './rota-seed.testutil';
import { ensureBandServices, listBandServices } from './band-rota';
import { saveSetlistRow } from './band-setlist';
import { bandSetlistFor } from './band-this-sunday';

async function ready(on: boolean) {
	const db = memoryD1();
	await seedRota(db, structuredClone(fixture) as Snapshot);
	await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, bandRota: on }, 'test', 'Pat');
	await ensureBandServices(db, '2026-11-20', '2026-12-31', 'Pat');
	const svc = (await listBandServices(db, '2026-11-20', '2026-12-31')).find(
		(s) => s.kind === 'cont' && s.needed
	)!;
	return { db, svc };
}

const add = (db: D1Database, serviceKey: string) =>
	saveSetlistRow(db, {
		serviceKey,
		title: 'Placeholder Song',
		songKey: 'G',
		bpm: '72',
		chartUrl: 'https://example.com/chart.pdf',
		recordingUrl: '',
		by: 'Pat'
	});

describe('band setlist on This Sunday', () => {
	it('is empty with no list, then shows titles and keys only', async () => {
		const { db, svc } = await ready(true);
		expect(await bandSetlistFor(db, svc.date)).toEqual([]);
		await add(db, svc.key);
		const out = await bandSetlistFor(db, `${svc.date}T10:00:00`);
		expect(out).toEqual([
			{
				label: 'Contemporary',
				playlistUrl: '',
				songs: [{ title: 'Placeholder Song', songKey: 'G' }]
			}
		]);
		expect(JSON.stringify(out)).not.toMatch(/example\.com|72/);
	});

	it('draws nothing while bandRota is off, or without a date', async () => {
		const { db, svc } = await ready(true);
		await add(db, svc.key);
		await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, bandRota: false }, 'test', 'Pat');
		expect(await bandSetlistFor(db, svc.date)).toEqual([]);
		expect(await bandSetlistFor(db, null)).toEqual([]);
	});
});
