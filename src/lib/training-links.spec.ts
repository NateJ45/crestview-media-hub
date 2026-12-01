// Training links: the code defaults round-trip through the editor shape, the checks refuse
// bad links and empty lists, and a bad or missing stored list falls back to the defaults.
import { describe, expect, it } from 'vitest';
import { BRUSH_UP } from './content/brush-up.js';
import { CHURCHFRONT } from './content/churchfront.js';
import { creativeGuides, guides } from './content/learn.js';
import {
	DEFAULT_LINKS,
	LINK_LISTS,
	defaultItems,
	readLinkItems,
	resolveLinks,
	validateLinkItems,
	type LinkListKey
} from './training-links.js';

describe('training links defaults', () => {
	it('read back exactly as the code lists', () => {
		const sorted = (xs: typeof guides) => xs.map((g) => ({ ...g, jobs: [...g.jobs].sort() }));
		expect(sorted(DEFAULT_LINKS.guides)).toEqual(sorted(guides));
		expect(DEFAULT_LINKS.creative).toEqual(creativeGuides);
		expect(DEFAULT_LINKS.brushUp).toEqual(BRUSH_UP);
		expect(DEFAULT_LINKS.churchfront).toEqual(CHURCHFRONT.picks);
	});

	it('pass their own checks, with permanent unique ids', () => {
		for (const l of LINK_LISTS) {
			const items = defaultItems(l.key);
			expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
			expect(validateLinkItems(l.key, items).ok, l.key).toBe(true);
		}
	});
});

describe('validateLinkItems', () => {
	const one = (over: Record<string, unknown>) => [{ ...defaultItems('churchfront')[0], ...over }];

	it('refuses a link that is not safe, beside the item and field', () => {
		const r = validateLinkItems('churchfront', one({ id: 'a', href: 'javascript:alert(1)' }));
		expect(r.ok).toBe(false);
		if (!r.ok) expect(r.problems.a.href).toBeTruthy();
	});

	it('refuses a missing title and an over-long note', () => {
		const r = validateLinkItems('churchfront', one({ id: 'a', title: '', why: 'x'.repeat(301) }));
		expect(r.ok).toBe(false);
		if (!r.ok) expect(Object.keys(r.problems.a).sort()).toEqual(['title', 'why']);
	});

	it('needs at least one live item and ignores archived ones', () => {
		expect(validateLinkItems('churchfront', []).ok).toBe(false);
		const r = validateLinkItems('churchfront', one({ archived: true }));
		expect(r.ok).toBe(false);
		const keep = [
			...defaultItems('churchfront').slice(0, 1),
			{ ...one({ id: 'z' })[0], archived: true, href: 'nope' }
		];
		expect(validateLinkItems('churchfront', keep).ok).toBe(true);
	});

	it('needs a job on a guide and whole minutes on a brush-up link', () => {
		const g = defaultItems('guides')[0];
		const noJob = validateLinkItems('guides', [
			{
				...g,
				id: 'g',
				job_sound: false,
				job_pp: false,
				job_stream: false,
				job_cam: false,
				job_photo: false,
				job_video: false,
				job_general: false
			}
		]);
		expect(noJob.ok).toBe(false);
		const b = defaultItems('brush-up')[0];
		expect(validateLinkItems('brush-up', [{ ...b, minutes: 'ten' }]).ok).toBe(false);
	});

	it('gives items without an id one, and repeats a fresh one', () => {
		const a = defaultItems('churchfront')[0];
		const r = validateLinkItems('churchfront', [
			{ ...a, id: '' },
			{ ...a, id: 'same' },
			{ ...a, id: 'same' }
		]);
		expect(r.ok).toBe(true);
		if (r.ok) expect(new Set(r.items.map((i) => i.id)).size).toBe(3);
	});

	it('drops unknown keys and unknown lists', () => {
		const r = validateLinkItems('churchfront', one({ evil: '<script>' }));
		if (r.ok) expect(r.items[0]).not.toHaveProperty('evil');
		expect(validateLinkItems('nope' as LinkListKey, []).ok).toBe(false);
	});
});

describe('resolveLinks', () => {
	it('uses a valid published list over the default', () => {
		const items = defaultItems('churchfront').slice(0, 2);
		items[0] = { ...items[0], title: 'Sam picked this' };
		const r = resolveLinks({ churchfront: { items } });
		expect(r.churchfront).toHaveLength(2);
		expect(r.churchfront[0].title).toBe('Sam picked this');
	});

	it('leaves archived items out of what readers see', () => {
		const items = defaultItems('churchfront').map((i, n) =>
			n === 0 ? { ...i, archived: true } : i
		);
		expect(resolveLinks({ churchfront: { items } }).churchfront).toHaveLength(items.length - 1);
	});

	it('never empties a screen: bad, empty or missing lists read the defaults', () => {
		for (const meta of [
			undefined,
			null,
			{},
			{ items: [] },
			{ items: 'x' },
			{ items: [{ id: 'a' }] }
		]) {
			expect(
				resolveLinks({ guides: meta, creative: meta, 'brush-up': meta, churchfront: meta })
			).toEqual(DEFAULT_LINKS);
		}
		expect(readLinkItems('guides', { items: [{ id: 'a' }] })).toBeNull();
	});

	it('groups creative lessons in the order they first appear', () => {
		const base = defaultItems('creative');
		const items = [
			{ ...base[0], id: '1', group: 'B' },
			{ ...base[0], id: '2', group: 'A' },
			{ ...base[0], id: '3', group: 'B' }
		];
		const r = resolveLinks({ creative: { items } }).creative;
		expect(r.map((g) => [g.title, g.items.length])).toEqual([
			['B', 2],
			['A', 1]
		]);
	});
});
