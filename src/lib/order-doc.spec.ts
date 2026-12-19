// The usual order's document rules: ids, checks, grouping and the fallback. Placeholder words.
import { describe, expect, it } from 'vitest';
import { ORDERS } from './content/order.js';
import {
	checkOrder,
	defaultOrder,
	metaFromOrder,
	orderFromMeta,
	rowsFromMeta,
	serviceFromOrderSlug
} from './order-doc.js';
import { cuesFor, weekOrder } from './worship.js';

const base = () => metaFromOrder(defaultOrder('Traditional')).items;
const known = () => base().map((i) => i.id);
let n = 0;
const make = () => `onew${++n}`;

describe('ids', () => {
	it('gives the code order its positions as ids, in order', () => {
		const ids = known();
		expect(ids).toEqual(ids.map((_, k) => String(k)));
		expect(ids.length).toBe(ORDERS.Traditional.sections.flatMap((s) => s.items).length);
	});

	it('keeps known ids, replaces repeated, missing and made-up position ids', () => {
		const items = base();
		const rows = [
			items[0],
			{ ...items[1], id: items[0].id },
			{ ...items[2], id: '' },
			{ ...items[3], id: '99' },
			{ ...items[4], id: 'o-kept' }
		];
		const c = checkOrder('Traditional', rows, known(), make);
		if (!c.ok) throw new Error(c.message);
		const ids = c.meta.items.map((i) => i.id);
		expect(ids[0]).toBe('0');
		expect(ids[1]).toMatch(/^onew/);
		expect(ids[2]).toMatch(/^onew/);
		expect(ids[3]).toMatch(/^onew/);
		expect(ids[4]).toBe('o-kept');
	});
});

describe('checks', () => {
	it('puts problems beside the field, by item id', () => {
		const rows = base();
		rows[1] = { ...rows[1], title: ' ', section: 'x'.repeat(41) };
		const c = checkOrder('Traditional', rows, known());
		expect(c.ok).toBe(false);
		if (c.ok) return;
		expect(Object.keys(c.problems[rows[1].id]).sort()).toEqual(['section', 'title']);
	});

	it('needs one live item, a known kind and short cues', () => {
		const all = base().map((i) => ({ ...i, archived: true }));
		expect(checkOrder('Traditional', all, known()).ok).toBe(false);
		const none = [{ ...base()[0], length: 'a while' }];
		expect(checkOrder('Traditional', none, known()).ok).toBe(false);
		const badKind = checkOrder('Traditional', [{ ...base()[0], kind: 'dance' }], known());
		expect(badKind.ok).toBe(false);
		const long = checkOrder('Traditional', [{ ...base()[0], cue_sound: 'x'.repeat(101) }], known());
		expect(long.ok === false && long.problems['0'].cue_sound).toBeTruthy();
	});

	it('reads editor rows and drops cues for jobs the service does not have', () => {
		const meta = metaFromOrder(defaultOrder('Contemporary'));
		const rows = rowsFromMeta(meta, ORDERS.Contemporary.jobs).map((r) => ({
			...r,
			cue_cam: 'Not a job here'
		}));
		const c = checkOrder(
			'Contemporary',
			rows,
			meta.items.map((i) => i.id)
		);
		if (!c.ok) throw new Error(c.message);
		expect(c.meta.items.every((i) => !('cam' in i.cues))).toBe(true);
		expect(c.meta.items[0].cues).toEqual(meta.items[0].cues);
	});
});

describe('readers', () => {
	it('round-trips the code order', () => {
		const o = orderFromMeta('Traditional', metaFromOrder(ORDERS.Traditional));
		expect(o).toEqual(defaultOrder('Traditional'));
	});

	it('groups neighbouring items by section and hides archived ones', () => {
		const items = base();
		items[0] = { ...items[0], archived: true };
		items[1] = { ...items[1], section: 'Arriving' };
		const o = orderFromMeta('Traditional', { items })!;
		expect(o.sections[0]).toMatchObject({ title: 'Arriving' });
		expect(o.sections[0].items.map((i) => i.id)).toEqual(['1']);
		expect(o.sections.flatMap((s) => s.items).some((i) => i.id === '0')).toBe(false);
	});

	it('gives null for anything unusable, so readers keep the code order', () => {
		for (const bad of [null, {}, { items: [] }, { items: 'x' }, { items: [{ id: '0' }] }])
			expect(orderFromMeta('Traditional', bad)).toBeNull();
	});

	it('knows the two slugs only', () => {
		expect(serviceFromOrderSlug('traditional')).toBe('Traditional');
		expect(serviceFromOrderSlug('contemporary')).toBe('Contemporary');
		expect(serviceFromOrderSlug('evening')).toBeNull();
	});
});

describe("this week's order reads the edited usual order", () => {
	it('keeps an item’s cues after it is renamed, and uses new cue words', () => {
		const items = metaFromOrder(defaultOrder('Contemporary')).items;
		const at = items.findIndex((i) => i.title === 'Message');
		items[at] = { ...items[at], title: 'Talk', cues: { sound: 'Placeholder cue' } };
		const usual = orderFromMeta('Contemporary', { items })!;
		expect(cuesFor('Contemporary', 'MESSAGE', usual)).toEqual({ sound: 'Placeholder cue' });
		const week = weekOrder(
			'Contemporary',
			{
				type: 'order',
				header: [],
				items: [{ heading: 'MESSAGE', kind: 'word', title: '', notes: [] }]
			} as never,
			null,
			usual
		);
		expect(week.sections[0].items[0].cues).toEqual({ sound: 'Placeholder cue' });
	});

	it('still uses the code order when given none', () => {
		expect(cuesFor('Contemporary', 'MESSAGE').sound).toBe(
			ORDERS.Contemporary.sections[1].items[1].cues.sound
		);
	});
});
