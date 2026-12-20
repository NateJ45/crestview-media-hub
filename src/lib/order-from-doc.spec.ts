// The document as an order, as pure rules (docs/FEATURE-RULES.md "The document as the order").
import { describe, expect, it } from 'vitest';
import { defaultOrder } from './order-doc';
import { docChanges, itemFromLeft, orderFromDoc } from './order-from-doc';
import { kindOf, type OrderLine, type ParsedOrder } from './worship';

const line = (heading: string, title = '', more: Partial<OrderLine> = {}): OrderLine => ({
	heading,
	title,
	kind: kindOf(heading),
	hymn: '',
	who: '',
	notes: [],
	...more
});
const doc = (items: OrderLine[], left: string[] = []): ParsedOrder => ({
	type: 'order',
	header: [],
	items,
	...(left.length ? { left } : {})
});
const usual = () => {
	const o = structuredClone(defaultOrder('Traditional'));
	for (const s of o.sections) for (const i of s.items) i.length = 240;
	return o;
};

describe('orderFromDoc', () => {
	it('takes the part and the usual length the document does not give, shared when split', () => {
		const r = orderFromDoc(
			'a',
			'Traditional',
			doc([
				line('PRELUDE', 'A Tune', { who: 'Jordan' }),
				line('SCRIPTURE READING', 'Psalm 1'),
				line('SCRIPTURE READING', 'Psalm 2'),
				line('SERMON', 'Neighbors', { who: 'Sam' }),
				line('SOMETHING NEW', 'A surprise')
			]),
			usual()
		);
		expect(r.items.map((i) => i.length)).toEqual([240, 120, 120, 240, 0]);
		expect(r.items[0].section).not.toBe(r.items[3].section);
		// One nobody has a usual place for stays with the item before it, with no length made up.
		expect(r.items[4].section).toBe(r.items[3].section);
		expect(r.items[0].who).toBe('Jordan');
	});

	it('is the same every time, so reading a file twice changes nothing', () => {
		const d = doc([line('PRELUDE', 'A Tune'), line('SERMON', 'Neighbors')]);
		const one = orderFromDoc('a', 'Traditional', d, usual());
		expect(orderFromDoc('a', 'Traditional', d, usual())).toEqual(one);
		expect(docChanges(one.lines, one.items, one).changes).toEqual([]);
	});

	it('hands back what it cannot place, whole, and never puts a song words on the order', () => {
		const long = 'A very long line '.repeat(20).trim();
		const r = orderFromDoc(
			'a',
			'Traditional',
			doc([line('HYMN', 'Placeholder Hymn', { notes: ['Words to be sung'] })], [long]),
			usual()
		);
		expect(JSON.stringify(r.items)).not.toContain('Words to be sung');
		expect(r.left.map((l) => l.text)).toEqual([long, 'Words to be sung']);
		const item = itemFromLeft(r.left[1], 'Worship');
		expect(item).toMatchObject({ title: 'Words to be sung', from: r.left[1].id });
	});

	it('keeps every item past the most an order holds', () => {
		const many = Array.from({ length: 45 }, (_, n) => line('SONG', `Song ${n}`));
		const r = orderFromDoc('a', 'Traditional', doc(many), usual());
		expect(r.items.length + r.left.length).toBe(45);
	});
});

describe('docChanges with no earlier document', () => {
	it('offers only what the document names, never a removal or a move', () => {
		const o = orderFromDoc(
			'a',
			'Traditional',
			doc([line('PRELUDE', 'A Tune'), line('SERMON', 'Neighbors')]),
			usual()
		);
		const mine = [
			...o.items.map((i) => ({ ...i, id: `m${i.id}` })),
			{ ...o.items[0], id: 'ours', title: 'Only ours' }
		].reverse();
		const next = orderFromDoc(
			'b',
			'Traditional',
			doc([line('PRELUDE', 'A Tune'), line('SERMON', 'Neighbors'), line('ANTHEM', 'New Anthem')]),
			usual()
		);
		const kinds = docChanges(null, mine, next).changes.map((c) => c.kind);
		expect(kinds).toEqual(['add']);
	});
});

describe('where each person stands', () => {
	const chart = {
		type: 'blocking' as const,
		head: ['What', 'Who', 'Where', 'Details'],
		rows: [
			['Prelude', 'Jordan', 'Organ', ''],
			['Sermon', 'Sam', 'Pulpit', '']
		]
	};
	const d = doc([
		line('PRELUDE', 'A Tune', { who: 'Jordan' }),
		line('WELCOME', '', { who: 'Pat', where: 'Center aisle' }),
		line('SERMON', 'Neighbors', { who: 'Sam' })
	]);

	it('comes from the document, else from the blocking chart, in its own field', () => {
		const r = orderFromDoc('a', 'Traditional', d, usual(), chart);
		expect(r.items.map((i) => i.where)).toEqual(['Organ', 'Center aisle', 'Pulpit']);
		expect(r.items.map((i) => i.notes)).toEqual([{}, {}, {}]);
		const plain = orderFromDoc('a', 'Traditional', d, usual());
		expect(plain.items.map((i) => i.where)).toEqual([undefined, 'Center aisle', undefined]);
	});

	it('tells the sermon from the music after it, whatever the chart calls it', () => {
		const rows = [
			['Scripture- Message', 'Sam', 'Pulpit', ''],
			['Sermon Meditation', 'Jordan', 'Organ', '']
		];
		const two = doc([line('SERMON', 'Neighbors'), line('SERMON MEDITATION')]);
		const r = orderFromDoc('a', 'Traditional', two, usual(), { ...chart, rows });
		expect(r.items.map((i) => i.where)).toEqual(['Pulpit', 'Organ']);
	});

	it('is offered when a newer document moves someone, never against an order kept before places', () => {
		const one = orderFromDoc('a', 'Traditional', d, usual());
		const moved = doc(d.items.map((l) => (l.where ? { ...l, where: 'Pulpit' } : l)));
		const two = orderFromDoc('b', 'Traditional', moved, usual());
		expect(docChanges(one.lines, one.items, two).changes).toMatchObject([
			{ kind: 'edit', patch: { where: 'Pulpit' } }
		]);
		const old = one.lines.map(({ where: _w, ...l }) => l);
		const bare = one.items.map(({ where: _w, ...i }) => i);
		expect(docChanges(old, bare, two).changes).toEqual([]);
	});

	it('puts the planner directions on the item, a song included', () => {
		const r = orderFromDoc(
			'a',
			'Traditional',
			doc([line('HYMN', 'A Hymn', { hymn: '12', directions: ['Led by Jordan'] })]),
			usual()
		);
		expect(r.items[0].notes).toEqual({ worship: 'Hymn 12; Led by Jordan' });
		expect(r.left).toEqual([]);
	});
});
