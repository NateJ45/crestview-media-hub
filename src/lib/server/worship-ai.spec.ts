// The AI fallback reader for worship orders, with a mocked model: what is kept, what is thrown
// away, and that nothing is sent unless the switch is on, the binding is there and the code
// readers found no run of service. Placeholder documents only (no real order of worship).
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { SAMPLE_ORDER, docx } from './docx.testutil';
import { plainFontPdf } from './pdf.testutil';
import {
	getWorshipDoc,
	importDoc,
	rereadWorshipDoc,
	rereadWorshipDocs,
	WORSHIP_AI_BULK
} from './worship-docs';
import {
	needsAi,
	orderAiFor,
	readOrderWithAi,
	setWorshipAi,
	validateAiOrder,
	worshipAiState,
	WORSHIP_AI_LIMITS,
	WORSHIP_AI_MODEL,
	type AiBinding
} from './worship-ai';

/** A layout the code readers cannot follow: item names in sentence case, one thing per line. */
const LINES = [
	'Sunday 22 November',
	'Evening gathering',
	'Gathering music: Sam at the piano',
	'Words of welcome from Pat',
	'We sing together: Placeholder Song One',
	'A reading from Psalm 100',
	'Leader: The placeholder words of a prayer.',
	'All: The placeholder reply of the people.',
	'The talk: A Placeholder Title',
	'We sing again: Placeholder Song Two',
	'Sending out'
];
const TEXT = LINES.join('\n');

const GOOD = {
	items: [
		{ heading: 'Gathering music', who: 'Sam' },
		{ heading: 'Words of welcome', who: 'Pat' },
		{ heading: 'We sing together', title: 'Placeholder Song One' },
		{ heading: 'A reading', notes: ['Psalm 100'] },
		{ heading: 'The talk', title: 'A Placeholder Title' },
		{ heading: 'We sing again', title: 'Placeholder Song Two' },
		{ heading: 'Sending out' }
	]
};

function fakeAi(reply: unknown | (() => Promise<unknown>)) {
	const calls: { model: string; inputs: unknown }[] = [];
	const ai: AiBinding = {
		async run(model, inputs) {
			calls.push({ model, inputs });
			return typeof reply === 'function' ? (reply as () => Promise<unknown>)() : reply;
		}
	};
	return { ai, calls };
}

function memoryR2() {
	const store = new Map<string, Uint8Array>();
	return {
		store,
		async put(key: string, bytes: Uint8Array) {
			store.set(key, bytes);
			return {};
		},
		async get(key: string) {
			const v = store.get(key);
			return v ? { arrayBuffer: async () => v.slice().buffer } : null;
		}
	} as unknown as R2Bucket & { store: typeof store };
}

const b64 = (b: Uint8Array) => Buffer.from(b).toString('base64');
const NOW = new Date('2026-11-18T19:00:00Z');
const att = (fileName: string, bytes: Uint8Array, messageId = 'msg-1') => ({
	messageId,
	receivedAt: '2026-11-18T18:13:10Z',
	subject: 'Worship Documents for Sunday November 22',
	fileName,
	data: b64(bytes)
});

describe('validateAiOrder', () => {
	it('keeps a good reply: every heading from the document, details under their own item', () => {
		const o = validateAiOrder(GOOD, TEXT)!;
		expect(o.type).toBe('order');
		expect(o.readBy).toBe('ai');
		expect(o.items.map((i) => i.heading)).toEqual(GOOD.items.map((i) => i.heading));
		expect(o.items[0].who).toBe('Sam');
		expect(o.items[2].title).toBe('Placeholder Song One');
		expect(o.items[3].notes).toEqual(['Psalm 100']);
		expect(o.items[3].kind).toBe('read');
		expect(o.items[2].kind).toBe('talk');
		expect(o.header).toEqual(['Sunday 22 November', 'Evening gathering']);
	});

	it('takes the reply as a JSON string too, and stores the document’s own capitals', () => {
		const shout = { items: GOOD.items.map((i) => ({ heading: i.heading.toUpperCase() })) };
		const o = validateAiOrder(JSON.stringify(shout), TEXT)!;
		expect(o.items[0].heading).toBe('Gathering music');
	});

	it('throws the whole reply away when one item is not in the document', () => {
		const invented = {
			items: [...GOOD.items.slice(0, 3), { heading: 'Offering' }, ...GOOD.items.slice(3)]
		};
		expect(validateAiOrder(invented, TEXT)).toBeNull();
	});

	it('throws it away when the items are out of document order or only part of a word', () => {
		const swapped = { items: [GOOD.items[1], GOOD.items[0], ...GOOD.items.slice(2)] };
		expect(validateAiOrder(swapped, TEXT)).toBeNull();
		const partWord = { items: [{ heading: 'Gather' }, ...GOOD.items.slice(1)] };
		expect(validateAiOrder(partWord, TEXT)).toBeNull();
	});

	it('a heading repeated straight after itself is one item, its extra titles kept as notes', () => {
		const text = [
			'Welcome from Pat',
			'Songs of worship',
			'1. Placeholder Song One',
			'2. Placeholder Song Two',
			'3. Placeholder Song Three',
			'The talk',
			'Sending out'
		].join('\n');
		const o = validateAiOrder(
			{
				items: [
					{ heading: 'Welcome', who: 'Pat' },
					{ heading: 'Songs of worship', title: 'Placeholder Song One' },
					{ heading: 'Songs of worship', title: 'Placeholder Song Two' },
					{ heading: 'Songs of worship', title: 'Placeholder Song Three' },
					{ heading: 'The talk' },
					{ heading: 'Sending out' }
				]
			},
			text
		)!;
		expect(o.items.map((i) => i.heading)).toEqual([
			'Welcome',
			'Songs of worship',
			'The talk',
			'Sending out'
		]);
		expect(o.items[1].title).toBe('Placeholder Song One');
		expect(o.items[1].notes).toEqual(['Placeholder Song Two', 'Placeholder Song Three']);
		// A repeat that leaves under four real items is still no order.
		const few = {
			items: [
				{ heading: 'Welcome' },
				{ heading: 'Welcome' },
				{ heading: 'The talk' },
				{ heading: 'Sending out' }
			]
		};
		expect(validateAiOrder(few, text)).toBeNull();
	});

	it('drops a title, a leader, a note or a hymn number that is not under its heading', () => {
		const o = validateAiOrder(
			{
				items: [
					{ heading: 'Gathering music', who: 'Jordan', hymn: '374' },
					// Written in the document, but under another item:
					{ heading: 'Words of welcome', title: 'Placeholder Song Two' },
					...GOOD.items.slice(2)
				]
			},
			TEXT
		)!;
		expect(o.items[0]).toMatchObject({ who: '', hymn: null });
		expect(o.items[1].title).toBe('');
	});

	it('throws away a malformed reply', () => {
		for (const bad of [
			null,
			'not json',
			'[]',
			{},
			{ items: 'many' },
			{ items: GOOD.items.slice(0, 3) }, // under four items is no order
			{ items: [...GOOD.items.slice(0, 4), 'Sending out'] },
			{ items: [...GOOD.items.slice(0, 4), { heading: 7 }] },
			{ items: [...GOOD.items.slice(0, 4), { heading: 'x'.repeat(200) }] },
			{ items: Array.from({ length: 80 }, () => ({ heading: 'Sending out' })) }
		])
			expect(validateAiOrder(bad, TEXT)).toBeNull();
	});
});

describe('readOrderWithAi', () => {
	it('asks the one model for JSON in a fixed shape and returns the checked order', async () => {
		const { ai, calls } = fakeAi({ response: GOOD });
		const o = await readOrderWithAi(ai, TEXT, 'Contemporary');
		expect(o?.items).toHaveLength(7);
		expect(calls).toHaveLength(1);
		expect(calls[0].model).toBe(WORSHIP_AI_MODEL);
		const inputs = calls[0].inputs as {
			messages: { content: string }[];
			response_format: { type: string };
		};
		expect(inputs.response_format.type).toBe('json_schema');
		expect(inputs.messages[1].content).toContain(TEXT);
	});

	it('a timeout, an error or an empty reply is null, never a throw', async () => {
		const slow = fakeAi(() => new Promise((r) => setTimeout(() => r({ response: GOOD }), 200)));
		expect(await readOrderWithAi(slow.ai, TEXT, 'Traditional', 10)).toBeNull();
		const broken = fakeAi(() => Promise.reject(new Error("JSON Mode couldn't be met")));
		expect(await readOrderWithAi(broken.ai, TEXT, 'Traditional')).toBeNull();
		expect(await readOrderWithAi(fakeAi(undefined).ai, TEXT, 'Traditional')).toBeNull();
	});

	it('does not send a document that is too long', async () => {
		const { ai, calls } = fakeAi({ response: GOOD });
		const long = TEXT + '\n' + 'word '.repeat(WORSHIP_AI_LIMITS.textChars / 5);
		expect(await readOrderWithAi(ai, long, 'Traditional')).toBeNull();
		expect(calls).toHaveLength(0);
	});
});

describe('the switch, the binding and the import paths', () => {
	let db: ReturnType<typeof memoryD1>;
	let r2: ReturnType<typeof memoryR2>;
	beforeEach(() => {
		db = memoryD1();
		r2 = memoryR2();
	});
	const hard = () => plainFontPdf(LINES);

	it('needs the fallback only for an order with words and no run of four items', () => {
		const four = { type: 'order', items: [1, 2, 3, 4] };
		expect(needsAi('order', { parsed: null, text: TEXT })).toBe(true);
		expect(needsAi('order', { parsed: { type: 'order', items: [1] }, text: TEXT })).toBe(true);
		expect(needsAi('order', { parsed: four, text: TEXT })).toBe(false);
		expect(needsAi('order', { parsed: null, text: null })).toBe(false);
		expect(needsAi('other', { parsed: null, text: TEXT })).toBe(false);
		expect(needsAi('blocking', { parsed: null, text: TEXT })).toBe(false);
	});

	it('switch off (the start) or no binding: no reader, so no call', async () => {
		const { ai, calls } = fakeAi({ response: GOOD });
		expect(await orderAiFor({ AI: ai }, db)).toBeNull();
		expect((await worshipAiState(db, { AI: ai })).on).toBe(false);
		await setWorshipAi(db, true, 'Sam');
		expect(await orderAiFor({}, db)).toBeNull();
		expect(await worshipAiState(db, {})).toMatchObject({ wanted: true, ready: false, on: false });
		await setWorshipAi(db, false, 'Sam');
		expect(await orderAiFor({ AI: ai }, db)).toBeNull();

		const r = await importDoc(db, r2, att('Order of Worship.pdf', hard()), NOW, {
			ai: await orderAiFor({ AI: ai }, db)
		});
		expect(r.ok && r.parsed).toBe(false);
		expect(r.ok && r.text).toBe(true);
		expect(calls).toHaveLength(0);
	});

	it('switch on: an order the code readers cannot follow is read and marked', async () => {
		const { ai, calls } = fakeAi({ response: GOOD });
		await setWorshipAi(db, true, 'Sam', NOW);
		const r = await importDoc(db, r2, att('Order of Worship.pdf', hard()), NOW, {
			ai: await orderAiFor({ AI: ai }, db, { now: NOW })
		});
		if (!r.ok) throw new Error('import failed');
		expect(r.kind).toBe('order');
		expect(calls).toHaveLength(1);
		const doc = (await getWorshipDoc(db, r.id))!;
		expect(doc.parsed).toMatchObject({ type: 'order', readBy: 'ai' });
		expect(doc.parsed?.type === 'order' && doc.parsed.items).toHaveLength(7);
		expect(doc.text).toContain('Sending out');
		expect(await worshipAiState(db, { AI: ai }, NOW)).toMatchObject({
			on: true,
			calls: 1,
			kept: 1
		});
		const row = db.raw.prepare(`SELECT action FROM audit WHERE action = 'worship-ai'`).all();
		expect(row).toHaveLength(1);
	});

	it('the code readers go first: a file they can read never reaches the model', async () => {
		const { ai, calls } = fakeAi({ response: GOOD });
		await setWorshipAi(db, true, 'Sam', NOW);
		const reader = await orderAiFor({ AI: ai }, db, { now: NOW });
		const r = await importDoc(db, r2, att('Order of Worship.docx', docx(SAMPLE_ORDER)), NOW, {
			ai: reader
		});
		if (!r.ok) throw new Error('import failed');
		expect(await rereadWorshipDoc(db, r2, r.id, 'Sam', NOW, reader)).toBe('ok');
		const doc = (await getWorshipDoc(db, r.id))!;
		expect(doc.parsed?.type).toBe('order');
		expect(doc.parsed?.type === 'order' && doc.parsed.readBy).toBeUndefined();
		expect(calls).toHaveLength(0);
	});

	it('a thrown-away reply, a failure or a timeout leaves the words and no items', async () => {
		await setWorshipAi(db, true, 'Sam', NOW);
		const invented = { items: [...GOOD.items, { heading: 'Offering' }] };
		const replies = [
			{ response: invented },
			{ response: 'not json' },
			() => Promise.reject(new Error('down')),
			() => new Promise((r) => setTimeout(() => r({ response: GOOD }), 200))
		];
		for (const [i, reply] of replies.entries()) {
			const { ai, calls } = fakeAi(reply);
			const r = await importDoc(db, r2, att('Order of Worship.pdf', hard(), `msg-${i}`), NOW, {
				ai: await orderAiFor({ AI: ai }, db, { now: NOW, timeoutMs: 10 })
			});
			if (!r.ok) throw new Error('import failed');
			expect(calls).toHaveLength(1);
			const doc = (await getWorshipDoc(db, r.id))!;
			expect(doc.parsed).toBeNull();
			expect(doc.text).toContain('Sending out');
		}
		expect(await worshipAiState(db, {}, NOW)).toMatchObject({ calls: 4, kept: 0 });
	});

	it('"Read again" uses it; a later failure keeps the document on the page as words', async () => {
		const r = await importDoc(db, r2, att('Order of Worship.pdf', hard()), NOW);
		if (!r.ok) throw new Error('import failed');
		expect((await getWorshipDoc(db, r.id))!.parsed).toBeNull();
		await setWorshipAi(db, true, 'Sam', NOW);
		const good = fakeAi({ response: GOOD });
		const reader = await orderAiFor({ AI: good.ai }, db, { now: NOW });
		expect(await rereadWorshipDoc(db, r2, r.id, 'Sam', NOW, reader)).toBe('ok');
		expect((await getWorshipDoc(db, r.id))!.parsed).toMatchObject({ readBy: 'ai' });
		// Switched off again: the next read is the code readers' alone.
		expect(await rereadWorshipDoc(db, r2, r.id, 'Sam', NOW, null)).toBe('ok');
		const doc = (await getWorshipDoc(db, r.id))!;
		expect(doc.parsed).toBeNull();
		expect(doc.text).toContain('Sending out');
	});

	it('stops at the day’s limit and at the limit for one "Read every file again"', async () => {
		await setWorshipAi(db, true, 'Sam', NOW);
		for (let i = 0; i < WORSHIP_AI_BULK + 2; i++)
			await importDoc(db, r2, att('Order of Worship.pdf', hard(), `m-${i}`), NOW);
		const bulk = fakeAi({ response: GOOD });
		const n = await rereadWorshipDocs(
			db,
			r2,
			'2026-11-01',
			'Sam',
			NOW,
			await orderAiFor({ AI: bulk.ai }, db, { now: NOW, max: WORSHIP_AI_BULK })
		);
		expect(n).toBe(WORSHIP_AI_BULK + 2);
		expect(bulk.calls).toHaveLength(WORSHIP_AI_BULK);

		const day = fakeAi({ response: GOOD });
		const reader = (await orderAiFor({ AI: day.ai }, db, { now: NOW }))!;
		for (let i = 0; i < WORSHIP_AI_LIMITS.perDay + 3; i++) await reader(TEXT, 'Traditional');
		expect(day.calls).toHaveLength(WORSHIP_AI_LIMITS.perDay - WORSHIP_AI_BULK);
		expect((await worshipAiState(db, {}, NOW)).calls).toBe(WORSHIP_AI_LIMITS.perDay);
	});
});
