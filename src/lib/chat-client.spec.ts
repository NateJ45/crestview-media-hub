import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/navigation', () => ({ invalidate: async () => {}, invalidateAll: async () => {} }));
const { Feed } = await import('./chat-client.svelte.js');

/** A hub with one room in it: what a person has read to moves only when the browser says so. */
function hub() {
	const room = { newest: 3, readUpTo: 1, reads: [] as number[] };
	const answer = () => ({
		messages: Array.from({ length: room.newest }, (_, i) => ({ id: i + 1, who: 'Pat', body: 'x' })),
		unread: room.newest - room.readUpTo,
		readUpTo: room.readUpTo,
		rev: room.newest,
		mayPost: true,
		ticket: null
	});
	vi.stubGlobal('fetch', async (_url: string, init?: { method?: string; body?: string }) => {
		if (init?.method !== 'POST') return Response.json(answer());
		const sent = JSON.parse(String(init.body)) as { op: string; last?: number };
		if (sent.op === 'read') {
			room.reads.push(sent.last!);
			room.readUpTo = Math.max(room.readUpTo, sent.last!);
		}
		return Response.json({ ok: true });
	});
	return room;
}
/** Let the answers that are out come back. */
const settle = () => new Promise((r) => setTimeout(r, 0));

describe('the crew chat behind a shut sheet', () => {
	beforeEach(() => vi.stubGlobal('document', { visibilityState: 'visible' }));
	afterEach(() => vi.unstubAllGlobals());

	it('reads nothing while it is shut, so its count is true', async () => {
		const room = hub();
		const feed = new Feed('sunday:x', 'Sam');
		feed.shown = false;
		await feed.load(true);
		feed.markRead();
		await settle();
		expect(room.reads).toEqual([]);
		expect(feed.unread).toBe(2);
	});

	it('reads what is there once it opens, and stops again when it shuts', async () => {
		const room = hub();
		const feed = new Feed('sunday:x', 'Sam');
		feed.shown = false;
		await feed.load(true);

		await feed.show(true);
		feed.markRead();
		await settle();
		expect(room.reads).toEqual([3]);

		await feed.show(false);
		expect(feed.unread).toBe(0);
		room.newest = 5;
		await feed.load();
		feed.markRead();
		await settle();
		expect(room.reads).toEqual([3]);
		expect(feed.unread).toBe(2);
	});

	it('starts the "New" line of the next opening where this person had read to', async () => {
		hub();
		const feed = new Feed('sunday:x', 'Sam');
		feed.shown = false;
		await feed.load(true);
		expect(feed.openedAt).toBe(1);
		await feed.show(true);
		// The line stays where it is while the room is being read.
		expect(feed.openedAt).toBe(1);
		feed.markRead();
		await settle();
		await feed.show(false);
		expect(feed.openedAt).toBe(3);
	});

	it('shut and opened again at once stays open', async () => {
		hub();
		const feed = new Feed('sunday:x', 'Sam');
		await feed.load(true);
		const shutting = feed.show(false);
		const opening = feed.show(true);
		await Promise.all([shutting, opening]);
		expect(feed.shown).toBe(true);
		expect(feed.openedAt).toBe(1);
	});
});
