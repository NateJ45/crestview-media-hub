import { describe, expect, it } from 'vitest';
import {
	OUTBOX_KEY,
	OUTBOX_MAX,
	OUTBOX_MAX_MS,
	addParcel,
	fieldsOf,
	loadOutbox,
	saveOutbox,
	sendOutbox,
	type Parcel,
	type SendResult
} from './outbox';

function memory() {
	const m = new Map<string, string>();
	return {
		getItem: (k: string) => m.get(k) ?? null,
		setItem: (k: string, v: string) => void m.set(k, v),
		removeItem: (k: string) => void m.delete(k),
		raw: m
	};
}

const parcel = (n: number, owner = 'a', at = 1000): Parcel => ({
	action: `/my/todos?/done&id=${n}`,
	fields: [],
	owner,
	at
});

describe('ticks saved on the phone (2026-12-11)', () => {
	it('keeps parcels in order and forgets them once empty', () => {
		const s = memory();
		saveOutbox(s, [parcel(1), parcel(2)]);
		expect(loadOutbox(s, 2000).map((p) => p.action)).toEqual([
			'/my/todos?/done&id=1',
			'/my/todos?/done&id=2'
		]);
		saveOutbox(s, []);
		expect(s.raw.has(OUTBOX_KEY)).toBe(false);
	});

	it('drops parcels older than a day and anything malformed', () => {
		const s = memory();
		s.setItem(
			OUTBOX_KEY,
			JSON.stringify([parcel(1, 'a', 0), parcel(2, 'a', OUTBOX_MAX_MS), { x: 1 }])
		);
		expect(loadOutbox(s, OUTBOX_MAX_MS + 10).map((p) => p.action)).toEqual([
			'/my/todos?/done&id=2'
		]);
		s.setItem(OUTBOX_KEY, 'not json');
		expect(loadOutbox(s)).toEqual([]);
	});

	it('holds at most OUTBOX_MAX, losing the oldest', () => {
		let list: Parcel[] = [];
		for (let i = 0; i < OUTBOX_MAX + 3; i++) list = addParcel(list, parcel(i));
		expect(list).toHaveLength(OUTBOX_MAX);
		expect(list[0].action).toBe('/my/todos?/done&id=3');
	});

	it('never keeps a form with a file in it', () => {
		const f = new FormData();
		f.set('step', 'cables');
		expect(fieldsOf(f)).toEqual([['step', 'cables']]);
		f.set('photo', new Blob(['x']), 'x.jpg');
		expect(fieldsOf(f)).toBeNull();
	});

	it('sends in order, once each, and stops at the first that cannot reach the hub', async () => {
		const posted: string[] = [];
		const answers: SendResult[] = ['sent', 'offline'];
		const out = await sendOutbox([parcel(1), parcel(2), parcel(3)], {
			viewer: () => 'a',
			post: async (p) => {
				posted.push(p.action);
				return { result: answers.shift() ?? 'sent' };
			}
		});
		expect(posted).toEqual(['/my/todos?/done&id=1', '/my/todos?/done&id=2']);
		expect(out.sent).toBe(1);
		expect(out.left.map((p) => p.action)).toEqual(['/my/todos?/done&id=2', '/my/todos?/done&id=3']);
	});

	it("drops another person's parcels unsent, and sends nothing before anyone is known", async () => {
		const posted: string[] = [];
		const post = async (p: Parcel) => {
			posted.push(p.owner);
			return { result: 'sent' as const };
		};
		const waiting = await sendOutbox([parcel(1, 'a')], { viewer: () => null, post });
		expect(waiting.left).toHaveLength(1);
		expect(posted).toEqual([]);
		const out = await sendOutbox([parcel(1, 'b'), parcel(2, 'a')], { viewer: () => 'a', post });
		expect(posted).toEqual(['a']);
		expect(out.left).toEqual([]);
	});

	it('drops a refused parcel and returns its words', async () => {
		const out = await sendOutbox([parcel(1)], {
			viewer: () => 'a',
			post: async () => ({ result: 'refused', words: 'It is already done.' })
		});
		expect(out).toEqual({ left: [], sent: 0, refused: ['It is already done.'] });
	});
});
