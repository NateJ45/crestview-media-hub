import { describe, expect, it } from 'vitest';
import { ORDERS } from './content/order.js';
import {
	SERVICE_ORDER_LIMITS as L,
	checkServiceItems,
	itemsFromOrder,
	orderFromItems,
	orderLines,
	parseStoredItems,
	setlistIdsOf,
	songKeyOf,
	songLines,
	staleWords
} from './service-order.js';

const base = (over: Record<string, unknown> = {}) => ({
	id: 'a1',
	section: 'Gathering',
	title: 'Welcome',
	kind: 'talk',
	...over
});
let n = 0;
const make = () => `made-${++n}`;
const ok = (raw: unknown, opts = {}) => {
	const c = checkServiceItems(raw, { make, ...opts });
	if (!c.ok) throw new Error(c.message + JSON.stringify(c.problems));
	return c.items;
};

describe('checkServiceItems', () => {
	it('keeps a clean item and fills the optional fields', () => {
		const [i] = ok([base()]);
		expect(i).toEqual({
			id: 'a1',
			section: 'Gathering',
			title: 'Welcome',
			kind: 'talk',
			who: '',
			length: 0,
			notes: {},
			cues: {},
			songId: null,
			songKey: '',
			setlistId: null
		});
	});

	it('drops line breaks everywhere, so a verse cannot be stored', () => {
		const verse = 'Amazing grace, how sweet the sound\n\nThat saved a wretch\r\nlike me';
		const [i] = ok([
			base({
				title: verse.slice(0, 60),
				who: 'Sam\nPat',
				notes: { av: 'one\ntwo', worship: '  x  ' },
				cues: { sound: 'mic\non' }
			})
		]);
		for (const v of [i.title, i.who, i.notes.av, i.notes.worship, i.cues.sound])
			expect(v).not.toMatch(/[\r\n]/);
		expect(i.who).toBe('Sam Pat');
		expect(i.notes).toEqual({ av: 'one two', worship: 'x' });
	});

	it('has no field that could hold a verse: every line is limited, and unknown fields are dropped', () => {
		const c = checkServiceItems([base({ title: 'x'.repeat(L.title + 1) })], { make });
		expect(c.ok).toBe(false);
		const [i] = ok([base({ lyrics: 'Amazing grace', words: 'verse one', body: 'v' })]);
		expect(Object.keys(i)).not.toContain('lyrics');
		expect(JSON.stringify(i)).not.toContain('Amazing');
	});

	it('refuses each limit with a problem beside the item', () => {
		const bad = (over: Record<string, unknown>, field: string) => {
			const c = checkServiceItems([base(over)], { make });
			expect(c.ok).toBe(false);
			if (!c.ok) expect(c.problems.a1[field]).toBeTruthy();
		};
		bad({ title: '' }, 'title');
		bad({ title: 'x'.repeat(L.title + 1) }, 'title');
		bad({ section: 'x'.repeat(L.section + 1) }, 'section');
		bad({ section: '' }, 'section');
		bad({ kind: 'lyrics' }, 'kind');
		bad({ who: 'x'.repeat(L.who + 1) }, 'who');
		bad({ length: L.length + 1 }, 'length');
		bad({ length: -1 }, 'length');
		bad({ length: 'long' }, 'length');
		bad({ notes: { av: 'x'.repeat(L.note + 1) } }, 'note_av');
		bad({ cues: { sound: 'x'.repeat(L.cue + 1) } }, 'cue_sound');
		bad({ songKey: 'H' }, 'songKey');
		bad({ songId: 'not a song!' }, 'songId');
		bad({ songId: 42 }, 'songId');
	});

	it('accepts the edges: 80 characters, 7200 seconds, a minor key', () => {
		const [i] = ok([
			base({ title: 'x'.repeat(L.title), length: L.length, songKey: 'F#m', kind: 'song' })
		]);
		expect(i.length).toBe(7200);
		expect(i.songKey).toBe('F#m');
	});

	it('limits the list to 40 items, removed ones counted', () => {
		const many = (k: number) =>
			Array.from({ length: k }, (_, x) => base({ id: `i${x}`, archived: x % 2 === 0 }));
		expect(checkServiceItems(many(40), { make }).ok).toBe(true);
		expect(checkServiceItems(many(41), { make }).ok).toBe(false);
	});

	it('keeps good ids, makes new ones for missing and repeated ids', () => {
		const items = ok([
			base({ id: 'keep' }),
			base({ id: 'keep' }),
			base({ id: '' }),
			base({ id: 'a b' })
		]);
		expect(items[0].id).toBe('keep');
		expect(new Set(items.map((i) => i.id)).size).toBe(4);
	});

	it('keeps the cues of the six jobs and drops other words, notes for the three teams only', () => {
		const [i] = ok([
			base({ cues: { sound: 'a', cam: 'b', stage: 'c' }, notes: { av: 'x', band: 'y' } })
		]);
		expect(i.cues).toEqual({ sound: 'a', cam: 'b' });
		expect(i.notes).toEqual({ av: 'x' });
	});

	it('needs one item left for a share, an empty working copy is allowed', () => {
		expect(checkServiceItems([], { make }).ok).toBe(true);
		expect(checkServiceItems([], { make, requireItems: true }).ok).toBe(false);
		expect(checkServiceItems([base({ archived: true })], { make, requireItems: true }).ok).toBe(
			false
		);
	});

	it('refuses a list that is not a list', () => {
		expect(checkServiceItems('nope').ok).toBe(false);
		expect(checkServiceItems(null).ok).toBe(false);
	});

	it('keeps removed items in the list, marked', () => {
		const [i] = ok([base({ archived: true })]);
		expect(i.archived).toBe(true);
	});
});

describe('parseStoredItems', () => {
	it('is null for nothing, bad JSON and bad items', () => {
		expect(parseStoredItems(null)).toBeNull();
		expect(parseStoredItems('{')).toBeNull();
		expect(parseStoredItems('[{"id":"a"}]')).toBeNull();
		expect(parseStoredItems(JSON.stringify([base()]))).toHaveLength(1);
	});
});

describe('a song key follows the setlist', () => {
	const song = ok([
		base({ kind: 'song', title: 'Placeholder Song', songKey: 'G', setlistId: 7 })
	])[0];
	it('reads the setlist row while it is on the setlist', () => {
		expect(songKeyOf(song, new Map([[7, 'A']]))).toBe('A');
		expect(songKeyOf(song, new Map([[7, 'Bb']]))).toBe('Bb');
	});
	it('falls back to the typed key when the row is gone', () => {
		expect(songKeyOf(song, new Map())).toBe('G');
	});
	it('uses the typed key with no setlist row at all', () => {
		const loose = ok([base({ kind: 'song', songKey: 'D' })])[0];
		expect(songKeyOf(loose, new Map([[7, 'A']]))).toBe('D');
	});
	it('puts the live key on the order and in the lines, for songs only', () => {
		const items = [song, ...ok([base({ id: 'b', title: 'Sermon', kind: 'word', songKey: 'C' })])];
		const o = orderFromItems('Contemporary', ['sound'], items, new Map([[7, 'A']]));
		expect(o.sections[0].items[0].key).toBe('A');
		expect(o.sections[0].items[1].key).toBeUndefined();
		expect(songLines(items, new Map([[7, 'A']]))).toEqual([
			{ title: 'Placeholder Song', key: 'A' }
		]);
		expect(orderLines(items, new Map([[7, 'A']]))).toEqual([
			{ title: 'Placeholder Song', key: 'A' },
			{ title: 'Sermon', key: '' }
		]);
		expect(setlistIdsOf(items)).toEqual([7]);
	});
});

describe('orderFromItems', () => {
	it('groups runs of one section, drops removed items and carries who, length and notes', () => {
		const items = ok([
			base({ id: '1', section: 'Gathering', title: 'Welcome', who: 'Sam', length: 120 }),
			base({ id: '2', section: 'Gathering', title: 'Gone', archived: true }),
			base({ id: '3', section: 'Word', title: 'Sermon', kind: 'word', notes: { av: 'Lectern' } })
		]);
		const o = orderFromItems('Traditional', ['sound'], items);
		expect(o.sections.map((s) => [s.title, s.items.map((i) => i.title)])).toEqual([
			['Gathering', ['Welcome']],
			['Word', ['Sermon']]
		]);
		expect(o.sections[0].items[0]).toMatchObject({ who: 'Sam', length: 120 });
		expect(o.sections[1].items[0].notes).toEqual({ av: 'Lectern' });
	});
});

describe('itemsFromOrder', () => {
	it('turns the usual order into a list that passes the checker', () => {
		const items = itemsFromOrder(ORDERS.Traditional, make);
		expect(items.length).toBeGreaterThan(4);
		const c = checkServiceItems(items, { make });
		expect(c.ok).toBe(true);
	});
});

describe('staleWords', () => {
	const now = new Date('2026-12-15T12:00:00Z');
	it('says who and how long ago', () => {
		expect(staleWords('Pat', '2026-12-15T11:59:00Z', now)).toBe(
			'Pat changed this a minute ago. Load their version.'
		);
		expect(staleWords('Pat', '2026-12-15T11:30:00Z', now)).toContain('30 minutes ago');
		expect(staleWords('', '2026-12-15T11:59:50Z', now)).toBe(
			'Someone changed this just now. Load their version.'
		);
	});
});
