// Field cards, the pure part: the built-in cards are valid, ids are unique and permanent, the
// camera words fill in, the checks refuse an empty list, and the room rules never name people.
import { describe, expect, it } from 'vitest';
import {
	CAMERA_MAKES,
	CAMERA_TOKENS,
	FIELD_CARD_JOBS,
	cleanFieldCard,
	defaultFieldCard,
	fillCamera,
	readFieldCard,
	readyCard,
	tickIds,
	validateFieldCard
} from './field-cards';

describe('field cards', () => {
	it('ships two valid built-in cards with unique ids across every list', () => {
		for (const job of FIELD_CARD_JOBS) {
			const card = defaultFieldCard(job);
			expect(validateFieldCard(job, card).ok, job).toBe(true);
			const ids = [...card.settings, ...card.steps, ...card.fixes, ...card.lines].map((i) => i.id);
			expect(new Set(ids).size, job).toBe(ids.length);
		}
		const photo = defaultFieldCard('photo').lines.map((l) => l.id);
		const video = defaultFieldCard('video').lines.map((l) => l.id);
		expect(photo.filter((id) => video.includes(id))).toEqual([]);
	});

	it('defaults to the church camera, a Canon, with "Being checked" on', () => {
		const card = defaultFieldCard('photo');
		expect(card.camera).toBe('canon');
		expect(card.checked).toBe(false);
		expect(readyCard(card).cameraLabel).toMatch(/Canon/);
	});

	it('fills every camera token for every make and leaves an unknown token alone', () => {
		for (const make of CAMERA_MAKES)
			for (const t of CAMERA_TOKENS) expect(fillCamera(`{${t}}`, make)).not.toMatch(/[{}]/);
		expect(fillCamera('Mode {shutterMode}', 'canon')).toBe('Mode Tv');
		expect(fillCamera('Mode {shutterMode}', 'nikon')).toBe('Mode S');
		expect(fillCamera('{nope}', 'canon')).toBe('{nope}');
		// Mid-sentence a leading "The" drops to lower case; at the start of a line or after a
		// colon it stays.
		expect(fillCamera('A white blob, {expComp} down.', 'canon')).toBe(
			'A white blob, the big dial on the back down.'
		);
		expect(fillCamera('{expComp} to +1', 'canon')).toBe('The big dial on the back to +1');
		expect(fillCamera('Too dark: {expComp} up', 'canon')).toBe(
			'Too dark: The big dial on the back up'
		);
	});

	it('leaves no token on the ready card', () => {
		for (const job of FIELD_CARD_JOBS) {
			const r = readyCard(defaultFieldCard(job));
			expect(JSON.stringify(r), job).not.toMatch(/\{(shutterMode|trackingFocus|expComp|battery)\}/);
		}
	});

	it('refuses a card with an emptied list or a blank field', () => {
		const card = defaultFieldCard('video');
		const allArchived = { ...card, fixes: card.fixes.map((f) => ({ ...f, archived: true })) };
		const r = validateFieldCard('video', allArchived);
		expect(r.ok).toBe(false);
		if (!r.ok) expect(r.message).toMatch(/at least one/);

		const blank = { ...card, steps: [{ id: 's1', text: '' }] };
		const b = validateFieldCard('video', blank);
		expect(b.ok).toBe(false);
		if (!b.ok) expect(b.problems.steps?.s1?.text).toBeTruthy();
	});

	it('keeps ids, gives new items one, drops unknown keys and a bad section', () => {
		const card = defaultFieldCard('photo');
		const raw = {
			...card,
			camera: 'polaroid',
			lines: [...card.lines, { text: 'A new line', section: 'nowhere', evil: '<x>' }]
		};
		const c = cleanFieldCard('photo', raw);
		expect(c.camera).toBe('canon');
		const added = c.lines.at(-1)!;
		expect(added.id).toBeTruthy();
		expect(added.section).toBe('rules');
		expect('evil' in added).toBe(false);
		expect(c.lines[0].id).toBe(card.lines[0].id);
	});

	it('reads a stored card, or null so the reader uses the built-in one', () => {
		expect(readFieldCard('photo', null)).toBeNull();
		expect(readFieldCard('photo', { settings: [] })).toBeNull();
		const { job: _j, ...meta } = defaultFieldCard('photo');
		expect(readFieldCard('photo', meta)?.settings.length).toBeGreaterThan(0);
	});

	it('only before and after lines can be ticked; archived lines drop off the card', () => {
		const card = defaultFieldCard('photo');
		const ids = tickIds(card);
		for (const l of card.lines)
			expect(ids.has(l.id), l.id).toBe(l.section === 'before' || l.section === 'after');
		const one = card.lines.find((l) => l.section === 'before')!;
		one.archived = true;
		expect(tickIds(card).has(one.id)).toBe(false);
		const before = readyCard(card).sections.find((s) => s.key === 'before')!;
		expect(before.ticks).toBe(true);
		expect(before.lines.some((l) => l.id === one.id)).toBe(false);
	});

	it('words the room rules about places and actions, never children or named people', () => {
		for (const job of FIELD_CARD_JOBS) {
			const rules = defaultFieldCard(job).lines.filter((l) => l.section === 'rules');
			for (const r of rules) expect(r.text, r.id).not.toMatch(/child|kid|under.?18|minor/i);
		}
	});
});
