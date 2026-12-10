// The band's learning path and help cards: valid shapes, calm words, nothing that moves the
// Training tab, and a published document wins over the code steps.
import { describe, expect, it } from 'vitest';
import { BAND_PATH_STEPS, BAND_PATH_SLUG, bandHelpDeck } from './band-help.js';
import { cleanPanic } from './panic.js';
import { signedOff } from './training-paths.js';
import { bandTours } from './tours/data/band.js';
import { memoryD1 } from './server/d1-sqlite.testutil';
import { createDocument, publish } from './server/documents';
import { bandPath } from './server/band-path';
import { cleanSteps, PATH_KIND } from './server/training-paths';

describe('band path', () => {
	it('is a valid path with no step a leader signs off', () => {
		expect(cleanSteps([...BAND_PATH_STEPS]).ok).toBe(true);
		for (const s of BAND_PATH_STEPS) expect(signedOff(s.kind), s.id).toBe(false);
		for (const w of ['confirm', 'decline', 'offer', 'swap', 'check-in'])
			expect(
				BAND_PATH_STEPS.some((s) => s.title.toLowerCase().includes(w)),
				w
			).toBe(true);
	});

	it('falls back to the code steps, and a published band path wins', async () => {
		const db = memoryD1();
		expect((await bandPath(db)).steps).toEqual([...BAND_PATH_STEPS]);
		const made = await createDocument(
			db,
			{
				kind: PATH_KIND,
				slug: BAND_PATH_SLUG,
				title: 'Our band path',
				body: '',
				meta: { steps: [{ id: 'one', kind: 'guide', title: 'Read this first', ref: '' }] }
			},
			'Pat'
		);
		if (!made.ok) throw new Error('create failed');
		expect((await bandPath(db)).steps.length).toBe(BAND_PATH_STEPS.length);
		await publish(db, made.doc.id, 'Pat');
		const live = await bandPath(db);
		expect(live.title).toBe('Our band path');
		expect(live.steps.map((s) => s.id)).toEqual(['one']);
	});

	it('ignores a published path that is not valid', async () => {
		const db = memoryD1();
		const made = await createDocument(
			db,
			{
				kind: PATH_KIND,
				slug: BAND_PATH_SLUG,
				title: 'Bad',
				body: '',
				meta: { steps: [{ id: 'X' }] }
			},
			'Pat'
		);
		if (!made.ok) throw new Error('create failed');
		await publish(db, made.doc.id, 'Pat');
		expect((await bandPath(db)).steps).toEqual([...BAND_PATH_STEPS]);
	});
});

describe('band help cards', () => {
	it('are cards the help door accepts, with a role to grab and no names', () => {
		const deck = bandHelpDeck();
		expect(deck.cards.length).toBeGreaterThanOrEqual(3);
		for (const c of deck.cards) {
			const r = cleanPanic({
				title: c.title,
				job: c.job,
				tries: c.tries.map((t) => ({ text: t.text, guide: '' })),
				grab: c.grab,
				gear: [],
				fallback: c.fallback
			});
			expect(r.ok, c.slug).toBe(true);
			expect(`${c.title} ${c.tries.map((t) => t.text).join(' ')} ${c.fallback}`).not.toMatch(
				/[–—]/
			);
		}
	});
});

describe('band tours', () => {
	it('are page tours (offered, never started) for band capabilities', () => {
		expect(bandTours.map((t) => [t.id, t.kind, t.cap])).toEqual([
			['band-welcome', 'page', 'band.read'],
			['band-desk', 'page', 'band.manage']
		]);
		for (const t of bandTours) for (const s of t.steps) expect(s.advance).toBeUndefined();
	});
});

describe('band path courses and guides', () => {
	it('points at the band courses and guides, and the new help cards are valid', () => {
		const refs = BAND_PATH_STEPS.map((s) => s.ref);
		for (const r of [
			'band-101',
			'band-practice',
			'band-together',
			'band-av-pastors',
			'choir-101',
			'worship/band/weekly-practice-checklist',
			'worship/choir-basics'
		])
			expect(refs, r).toContain(r);
		const slugs = bandHelpDeck().cards.map((c) => c.slug);
		expect(new Set(slugs).size).toBe(slugs.length);
		for (const s of ['band-no-monitor', 'band-feedback', 'band-too-loud'])
			expect(slugs).toContain(s);
		expect(slugs.length).toBeGreaterThanOrEqual(14);
	});
});
