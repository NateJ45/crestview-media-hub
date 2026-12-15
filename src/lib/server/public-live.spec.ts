// A public page's live values are loaded for the blocks it has.
import { describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Block } from '#lib/blocks/types.js';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { loadPublicLive } from './public-live';

describe('loadPublicLive shadow Sundays', () => {
	// `firstSunday` is the one /av uses.
	it.each(['firstSunday', 'shadowSundays'] as const)(
		'loads the next Sundays for a %s block, as many as it asks for',
		async (type) => {
			const db = memoryD1();
			await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
			const block = { id: 'sunday', type, count: 2 } as unknown as Block;
			const live = await loadPublicLive(db, [block], '2026-11-19');
			expect(live.sundays).toHaveLength(2);
		}
	);
});
