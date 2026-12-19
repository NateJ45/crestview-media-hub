// Team news over the real migrations (node:sqlite) and the fixture rota: who an item is for,
// pinned first then newest, the "New" marker, the Wednesday email's pinned items and the
// editor's checks. Placeholder names and words only.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { fitsReader, newSlug, readAnnouncementMeta, sortNews } from '#lib/announcements.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { archive, publish, saveDraft } from './documents';
import {
	checkAnnouncement,
	createAnnouncement,
	listForSearch,
	markSeen,
	newsCard,
	newsFor,
	pinnedForEmail,
	readerFor,
	unreadNews
} from './announcements';

const TODAY = '2026-11-25';
const t = (min: number) => new Date(Date.UTC(2026, 10, 25, 12, min));

let db: ReturnType<typeof memoryD1>;
beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
});

async function post(
	title: string,
	opts: { audience?: string; pinUntil?: string | null; at?: number; live?: boolean } = {}
) {
	const made = await createAnnouncement(db, title, 'Sam', t(opts.at ?? 0));
	if (!made.ok) throw new Error(made.problem);
	const saved = await saveDraft(
		db,
		made.doc.id,
		{
			title,
			body: `Some words about ${title}.`,
			meta: { audience: opts.audience ?? 'all', pinUntil: opts.pinUntil ?? null }
		},
		'Sam',
		t(opts.at ?? 0)
	);
	if (!saved.ok) throw new Error(saved.problem);
	if (opts.live !== false) await publish(db, made.doc.id, 'Sam', '', t(opts.at ?? 0));
	return made.doc;
}

describe('the pure parts', () => {
	it('reads meta safely, defaulting to everyone and not pinned', () => {
		expect(readAnnouncementMeta({})).toEqual({ audience: 'all', pinUntil: null });
		expect(readAnnouncementMeta({ audience: 'Boss', pinUntil: 'soon' })).toEqual({
			audience: 'all',
			pinUntil: null
		});
		expect(readAnnouncementMeta({ audience: 'Sound', pinUntil: '2026-12-01' })).toEqual({
			audience: 'Sound',
			pinUntil: '2026-12-01'
		});
	});
	it('fits a reader by job or service; editors see everything', () => {
		const r = {
			seesAll: false,
			jobs: new Set(['Sound']),
			services: new Set(['Traditional']),
			worship: false
		};
		expect(fitsReader('all', r)).toBe(true);
		// Worship news: only worship readers, never an AV volunteer by job or service alone.
		expect(fitsReader('worship', r)).toBe(false);
		expect(fitsReader('worship', { ...r, worship: true })).toBe(true);
		expect(fitsReader('worship', { ...r, seesAll: true })).toBe(true);
		expect(fitsReader('Sound', r)).toBe(true);
		expect(fitsReader('Traditional', r)).toBe(true);
		expect(fitsReader('Camera', r)).toBe(false);
		expect(fitsReader('Contemporary', r)).toBe(false);
		expect(fitsReader('Camera', { ...r, seesAll: true })).toBe(true);
	});
	it('sorts pinned first, then newest', () => {
		const items = [
			{ slug: 'a', pinned: false, publishedAt: '2026-11-25T10:00:00Z' },
			{ slug: 'b', pinned: true, publishedAt: '2026-11-20T10:00:00Z' },
			{ slug: 'c', pinned: false, publishedAt: '2026-11-25T11:00:00Z' }
		];
		expect(sortNews(items).map((i) => i.slug)).toEqual(['b', 'c', 'a']);
	});
	it('makes short slugs the documents store accepts', () => {
		for (let i = 0; i < 50; i++) expect(newSlug()).toMatch(/^[a-z][a-z0-9]{7}$/);
	});
	it('checks the editor input in plain words', () => {
		const ok = { title: 'New cables', body: 'x', audience: 'all', pinUntil: '' };
		expect(checkAnnouncement(ok, TODAY)).toBeNull();
		expect(checkAnnouncement({ ...ok, title: ' ' }, TODAY)?.field).toBe('title');
		expect(checkAnnouncement({ ...ok, audience: 'Boss' }, TODAY)?.field).toBe('audience');
		expect(checkAnnouncement({ ...ok, pinUntil: '2026-11-24' }, TODAY)?.field).toBe('pinUntil');
		expect(checkAnnouncement({ ...ok, pinUntil: TODAY }, TODAY)).toBeNull();
	});
});

describe('who sees what', () => {
	it('works out jobs from the rota and Training tab, services from the Roster', async () => {
		// Drew is paused: no Sundays, no Training row, says Traditional.
		const drew = await readerFor(db, 'Drew', ['volunteer'], TODAY);
		expect([...drew.services]).toEqual(['Traditional']);
		expect(drew.jobs.size).toBe(0);
		// Sam: Training tab says Sound and Stream trained, ProPresenter training; Both services.
		const sam = await readerFor(db, 'Sam', ['volunteer'], TODAY);
		expect(sam.jobs.has('Sound') && sam.jobs.has('Stream') && sam.jobs.has('ProPresenter')).toBe(
			true
		);
		expect(sam.services.has('Traditional') && sam.services.has('Contemporary')).toBe(true);
		expect((await readerFor(db, 'Pat', ['coordinator'], TODAY)).seesAll).toBe(true);
	});

	it('shows only published items meant for the reader, pinned first then newest', async () => {
		await post('For all', { at: 1 });
		await post('For contemporary', { audience: 'Contemporary', at: 2 });
		await post('Pinned for trad', { audience: 'Traditional', pinUntil: '2026-12-01', at: 0 });
		await post('A draft', { at: 3, live: false });
		const drew = await readerFor(db, 'Drew', ['volunteer'], TODAY);
		const seen = await newsFor(db, drew, 'Drew', TODAY);
		expect(seen.map((n) => n.title)).toEqual(['Pinned for trad', 'For all']);
		const coord = await readerFor(db, 'Pat', ['coordinator'], TODAY);
		expect((await newsFor(db, coord, 'Pat', TODAY)).map((n) => n.title)).toEqual([
			'Pinned for trad',
			'For contemporary',
			'For all'
		]);
	});

	it('stops pinning after the pin date, and archived items disappear', async () => {
		await post('Old pin', { pinUntil: '2026-11-26', at: 0 });
		const gone = await post('Archived one', { at: 5 });
		await archive(db, gone.id, 'Sam');
		const r = await readerFor(db, 'Drew', ['volunteer'], '2026-11-27');
		const items = await newsFor(db, r, 'Drew', '2026-11-27');
		expect(items.map((n) => [n.title, n.pinned])).toEqual([['Old pin', false]]);
	});

	it('marks items New until Team news is opened, and only moves forward', async () => {
		await post('First', { at: 1 });
		const r = await readerFor(db, 'Drew', ['volunteer'], TODAY);
		expect((await newsCard(db, 'Drew', ['volunteer'], TODAY)).unread).toBe(1);
		expect(await unreadNews(db, 'Drew', ['volunteer'], TODAY)).toBe(1);
		await markSeen(db, 'Drew', t(10));
		await markSeen(db, 'Drew', t(2)); // an older time never moves it back
		expect((await newsFor(db, r, 'Drew', TODAY))[0].unread).toBe(false);
		expect(await unreadNews(db, 'Drew', ['volunteer'], TODAY)).toBe(0);
		await post('Second', { at: 20 });
		const card = await newsCard(db, 'Drew', ['volunteer'], TODAY);
		expect(card).toMatchObject({ total: 2, unread: 1 });
		expect(card.items[0]).toMatchObject({ title: 'Second', unread: true });
	});

	it('keeps the first-published date when a live post is edited and published again', async () => {
		const first = await post('First', { at: 1 });
		await post('Second', { at: 5 });
		const r = await readerFor(db, 'Drew', ['volunteer'], TODAY);
		await markSeen(db, 'Drew', t(10));
		// A later fix (a typo, a new cover): saved and published again at minute 30.
		const saved = await saveDraft(
			db,
			first.id,
			{ title: 'First', body: 'Fixed words.', meta: { audience: 'all', pinUntil: null } },
			'Sam',
			t(30)
		);
		if (!saved.ok) throw new Error(saved.problem);
		await publish(db, first.id, 'Sam', 'Fixed a typo', t(30));
		const items = await newsFor(db, r, 'Drew', TODAY);
		// Still dated minute 1, still under the newer post, not New again; the words are the new ones.
		expect(items.map((n) => n.title)).toEqual(['Second', 'First']);
		expect(items[1]).toMatchObject({ publishedAt: t(1).toISOString(), unread: false });
		expect(items[1].body).toBe('Fixed words.');
	});

	it('gives the Wednesday email at most three pinned items for that person', async () => {
		for (let i = 0; i < 4; i++) await post(`Pin ${i}`, { pinUntil: '2026-12-01', at: i });
		await post('Not pinned', { at: 9 });
		await post('Pinned for contemporary', { audience: 'Contemporary', pinUntil: '2026-12-01' });
		const r = await readerFor(db, 'Drew', [], TODAY);
		const pins = await pinnedForEmail(db, r, TODAY);
		expect(pins.map((p) => p.title)).toEqual(['Pin 3', 'Pin 2', 'Pin 1']);
	});

	it('lists live items for the search', async () => {
		await post('Searchable', { at: 1 });
		await post('Draft', { live: false });
		const rows = await listForSearch(db, TODAY);
		expect(rows.map((r) => r.title)).toEqual(['Searchable']);
		expect(rows[0].body).toContain('Searchable');
	});
});
