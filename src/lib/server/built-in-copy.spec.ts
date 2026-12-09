// The first save of a built-in thing keeps the code default as the oldest revision
// ('create', note "The built-in copy"), so History can return to it; and "Use the built-in"
// (archive) makes readers fall back to the code copy. Placeholder content only.
import { beforeEach, describe, expect, it } from 'vitest';
import { ORDERS } from '#lib/content/order.js';
import { HUB_SETTINGS_DEFAULTS, SETTINGS_KIND, SETTINGS_SLUG } from '#lib/hub-settings.js';
import { JOB_KIND, defaultJobWording } from '#lib/job-wording.js';
import { LINKS_KIND, LINK_LISTS, defaultItems } from '#lib/training-links.js';
import {
	ORDER_KIND,
	defaultOrder,
	defaultOrders,
	metaFromOrder,
	orderSlug,
	rowsFromMeta
} from '#lib/order-doc.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { BUILT_IN_NOTE, getBySlug, listRevisions, publish, type Doc } from './documents';
import { getHubSettings, restoreHubSettings, saveHubSettings } from './hub-settings';
import { restoreJobWording, saveJobWording } from './job-wording';
import { getUsualOrders, saveOrder, archiveOrder, unarchiveOrder } from './order-docs';
import {
	archiveLinks,
	getTrainingLinks,
	restoreLinks,
	saveLinks,
	unarchiveLinks
} from './training-links';

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

async function seedRevs(doc: Doc | null) {
	const revs = await listRevisions(db, doc!.id);
	expect(revs).toHaveLength(2);
	const first = revs[1];
	expect(first).toMatchObject({ action: 'create', note: BUILT_IN_NOTE });
	return first;
}

describe('built-in copy in History', () => {
	it('job wording', async () => {
		const edited = { ...defaultJobWording('sound'), what: 'Sam changed this.' };
		await saveJobWording(db, 'sound', edited, 'Edit', 'Pat');
		const doc = await getBySlug(db, JOB_KIND, 'sound');
		const first = await seedRevs(doc);
		expect(first.meta).toEqual({ ...defaultJobWording('sound') });
		await restoreJobWording(db, 'sound', first.id, 'Pat');
		expect((await getBySlug(db, JOB_KIND, 'sound'))!.meta).toEqual({
			...defaultJobWording('sound')
		});
	});

	it('training links', async () => {
		const key = LINK_LISTS[0].key;
		const items = defaultItems(key);
		items[0] = { ...items[0], title: 'Sam picked this' };
		await saveLinks(db, key, items, 'Edit', 'Pat');
		const doc = await getBySlug(db, LINKS_KIND, LINK_LISTS[0].slug);
		const first = await seedRevs(doc);
		expect(first.meta).toEqual({ items: defaultItems(key) });
		const r = await restoreLinks(db, key, first.id, 'Pat');
		expect(r.ok && r.doc.meta).toEqual({ items: defaultItems(key) });
	});

	it('hub settings', async () => {
		await saveHubSettings(
			db,
			{ ...HUB_SETTINGS_DEFAULTS, liveEmbedUrl: 'https://example.com/live' },
			'Edit',
			'Pat'
		);
		const doc = await getBySlug(db, SETTINGS_KIND, SETTINGS_SLUG);
		const first = await seedRevs(doc).catch(async () => {
			// settings publish at once, so there are more than two revisions: check the oldest
			const revs = await listRevisions(db, doc!.id);
			return revs[revs.length - 1];
		});
		expect(first).toMatchObject({ action: 'create', note: BUILT_IN_NOTE });
		expect(first.meta).toEqual({ ...HUB_SETTINGS_DEFAULTS });
		await restoreHubSettings(db, first.id, 'Pat');
		expect(await getHubSettings(db)).toEqual(HUB_SETTINGS_DEFAULTS);
	});

	it('usual order', async () => {
		const rows = rowsFromMeta(metaFromOrder(defaultOrder('Traditional')), [
			...ORDERS.Traditional.jobs
		]);
		rows[0].title = 'Quiet start';
		await saveOrder(db, 'Traditional', rows, 'Edit', 'Pat');
		const doc = await getBySlug(db, ORDER_KIND, orderSlug('Traditional'));
		const first = await seedRevs(doc);
		expect(first.meta).toEqual({ ...metaFromOrder(defaultOrder('Traditional')) });
		const { restore } = await import('./documents');
		const r = await restore(db, doc!.id, first.id, 'Pat');
		expect(r.ok && r.doc.meta).toEqual({ ...metaFromOrder(defaultOrder('Traditional')) });
	});
});

describe('use the built-in (archive)', () => {
	it('links fall back to the code list while archived, and come back', async () => {
		const key = LINK_LISTS[0].key;
		const items = defaultItems(key);
		items[0] = { ...items[0], title: 'Sam picked this' };
		await saveLinks(db, key, items, 'Edit', 'Pat');
		const doc = (await getBySlug(db, LINKS_KIND, LINK_LISTS[0].slug))!;
		await publish(db, doc.id, 'Pat');
		const edited = await getTrainingLinks(db);
		await archiveLinks(db, key, 'Pat');
		expect((await getBySlug(db, LINKS_KIND, LINK_LISTS[0].slug))!.status).toBe('archived');
		const fallback = await getTrainingLinks(db);
		expect(fallback).not.toEqual(edited);
		expect(JSON.stringify(fallback)).not.toContain('Sam picked this');
		await unarchiveLinks(db, key, 'Pat');
		expect(await getTrainingLinks(db)).toEqual(edited);
	});

	it('the usual order falls back to the code order while archived, and comes back', async () => {
		const rows = rowsFromMeta(metaFromOrder(defaultOrder('Traditional')), [
			...ORDERS.Traditional.jobs
		]);
		rows[0].title = 'Quiet start';
		await saveOrder(db, 'Traditional', rows, 'Edit', 'Pat');
		const doc = (await getBySlug(db, ORDER_KIND, orderSlug('Traditional')))!;
		await publish(db, doc.id, 'Pat');
		const edited = await getUsualOrders(db);
		expect(edited.Traditional).not.toEqual(defaultOrders().Traditional);
		await archiveOrder(db, 'Traditional', 'Pat');
		expect((await getUsualOrders(db)).Traditional).toEqual(defaultOrders().Traditional);
		await unarchiveOrder(db, 'Traditional', 'Pat');
		expect(await getUsualOrders(db)).toEqual(edited);
		expect(await archiveOrder(db, 'Contemporary', 'Pat')).toMatchObject({ ok: false });
	});
});
