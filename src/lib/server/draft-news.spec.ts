// The news item offered after a copy: a draft only, never in front of a volunteer.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { getDocument } from './documents';
import { listForSearch, newsFor, readerFor } from './announcements';
import { DRAFT_NEWS_BODY, draftRotaNews } from './draft-news';

const TODAY = '2026-11-25';
let db: ReturnType<typeof memoryD1>;
beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
});

describe('draftRotaNews', () => {
	it('makes a draft with the starting words, never published', async () => {
		const r = await draftRotaNews(db, 'Sam', new Date('2026-11-25T12:00:00Z'));
		if (!r.ok) throw new Error(r.problem);
		const doc = (await getDocument(db, r.doc.id))!;
		expect(doc.kind).toBe('announcement');
		expect(doc.status).toBe('draft');
		expect(doc.published).toBeNull();
		expect(doc.body).toBe(DRAFT_NEWS_BODY);
	});

	it('is not visible to a volunteer reader, nor in search', async () => {
		await draftRotaNews(db, 'Sam');
		const volunteer = await readerFor(db, 'Sam', ['volunteer'], TODAY);
		expect(await newsFor(db, volunteer, 'Sam', TODAY)).toEqual([]);
		expect(await listForSearch(db, TODAY)).toEqual([]);
	});
});
