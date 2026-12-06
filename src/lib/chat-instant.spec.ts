// Instant room switching: the tab's room memory. Placeholder rooms and words only.
import { describe, expect, it } from 'vitest';
import {
	createRoomMemory,
	FRESH_MS,
	MAX_AGE_MS,
	MAX_ROOMS,
	roomApi,
	WARM_MS,
	type RoomPageLike
} from './chat-instant';

type Reply = { messages: string[]; info?: RoomPageLike };

function setup() {
	let now = 1_000_000;
	const calls: string[] = [];
	const fresh: string[] = [];
	const gone: string[] = [];
	/** What the hub answers per room: a label, or a status. */
	const hub = new Map<string, { label: string; messages: string[]; draft?: string } | number>();
	let hold: (() => void) | null = null;
	let held: Promise<void> | null = null;
	const fetcher = (async (input: RequestInfo | URL) => {
		const url = new URL(String(input), 'https://hub.example');
		const id = url.searchParams.get('room') ?? '';
		calls.push(id);
		if (held) await held;
		const a = hub.get(id);
		if (a === undefined || typeof a === 'number')
			return new Response('{}', { status: typeof a === 'number' ? a : 404 });
		const body: Reply = {
			messages: a.messages,
			info: { room: { id, draft: a.draft ?? '', label: a.label } as never, crewRoom: null }
		};
		return new Response(JSON.stringify(body), { status: 200 });
	}) as typeof fetch;
	const memory = createRoomMemory<Reply>({
		fetch: fetcher,
		now: () => now,
		onFresh: (id) => fresh.push(id),
		onGone: (id) => gone.push(id)
	});
	return {
		memory,
		hub,
		calls,
		fresh,
		gone,
		tick: (ms: number) => (now += ms),
		pause() {
			held = new Promise<void>((r) => (hold = r));
		},
		resume() {
			hold?.();
			held = null;
		},
		settle: () => new Promise((r) => setTimeout(r, 0))
	};
}

const label = (p: unknown) => (p as { room: { label: string } }).room.label;

describe('the door it asks', () => {
	it('is the messages door with the page details, the room id encoded', () => {
		expect(roomApi('dm:abc')).toBe('/my/chat/api?room=dm%3Aabc&info=1');
	});
});

describe('opening a room', () => {
	it('waits for the hub the first time, then answers a switch at once and asks behind it', async () => {
		const t = setup();
		t.hub.set('team:av', { label: 'AV', messages: ['one'] });
		expect(label(await t.memory.open('team:av', true))).toBe('AV');
		expect(t.calls).toEqual(['team:av']);

		t.tick(60_000);
		t.pause(); // the hub is slow: the copy must not wait for it
		const page = await t.memory.open('team:av', true);
		expect(label(page)).toBe('AV');
		expect(t.calls).toEqual(['team:av', 'team:av']);
		t.resume();
		await t.settle();
		expect(t.fresh).toEqual([]); // nothing changed: no reload
	});

	it('says so when the fresh page details differ from the copy shown', async () => {
		const t = setup();
		t.hub.set('team:av', { label: 'AV', messages: [] });
		await t.memory.open('team:av', true);
		t.tick(60_000);
		t.hub.set('team:av', { label: 'AV crew', messages: [] });
		expect(label(await t.memory.open('team:av', true))).toBe('AV');
		await t.settle();
		expect(t.fresh).toEqual(['team:av']);
		// The reload that follows is the room on screen: it gets the answer that just landed.
		expect(label(await t.memory.open('team:av', false))).toBe('AV crew');
		expect(t.calls).toHaveLength(2);
	});

	it('never answers the room on screen from an old copy', async () => {
		const t = setup();
		t.hub.set('team:av', { label: 'AV', messages: [] });
		await t.memory.open('team:av', true);
		t.tick(FRESH_MS + 1);
		t.hub.set('team:av', { label: 'Renamed', messages: [] });
		expect(label(await t.memory.open('team:av', false))).toBe('Renamed');
	});

	it('does not show a copy that is too old', async () => {
		const t = setup();
		t.hub.set('team:av', { label: 'AV', messages: [] });
		await t.memory.open('team:av', true);
		t.tick(MAX_AGE_MS + 1);
		t.hub.set('team:av', { label: 'Later', messages: [] });
		expect(label(await t.memory.open('team:av', true))).toBe('Later');
		expect(t.memory.messages('nowhere')).toBeNull();
	});

	it('a room this person may not open is gone, with or without a copy', async () => {
		const t = setup();
		expect(await t.memory.open('room:9', true)).toBe('gone');
		t.hub.set('team:av', { label: 'AV', messages: ['one'] });
		await t.memory.open('team:av', true);
		t.tick(60_000);
		t.hub.set('team:av', 404);
		await t.memory.open('team:av', true); // the copy, for a moment
		await t.settle();
		expect(t.gone).toEqual(['team:av']);
		expect(t.memory.has('team:av')).toBe(false);
		expect(t.memory.messages('team:av')).toBeNull();
		expect(await t.memory.open('team:av', false)).toBe('gone');
	});

	it('a failed request with no copy is null, and keeps a copy that is there', async () => {
		const t = setup();
		t.hub.set('team:av', 500);
		expect(await t.memory.open('team:av', true)).toBeNull();
		t.hub.set('team:av', { label: 'AV', messages: ['one'] });
		await t.memory.open('team:av', true);
		t.tick(60_000);
		t.hub.set('team:av', 500);
		expect(label(await t.memory.open('team:av', true))).toBe('AV');
		await t.settle();
		expect(t.memory.has('team:av')).toBe(true);
		expect(t.gone).toEqual([]);
	});
});

describe('one request to open a room', () => {
	it('hands the first load the request in the air, then the answer that just landed', async () => {
		const t = setup();
		t.hub.set('team:av', { label: 'AV', messages: ['one'] });
		t.pause();
		const opening = t.memory.open('team:av', true);
		const first = t.memory.first('team:av');
		expect(first).not.toBeNull();
		t.resume();
		await opening;
		expect((await first!).reply?.messages).toEqual(['one']);
		expect((await t.memory.first('team:av')!).reply?.messages).toEqual(['one']);
		expect(t.calls).toHaveLength(1);
		t.tick(FRESH_MS + 1);
		expect(t.memory.first('team:av')).toBeNull(); // too old: the room asks for itself
	});

	it('keeps the copy of the open room current as it reads again', async () => {
		const t = setup();
		t.hub.set('team:av', { label: 'AV', messages: ['one'] });
		await t.memory.open('team:av', true);
		t.memory.remember('team:av', { messages: ['one', 'two'] });
		expect(t.memory.messages('team:av')?.messages).toEqual(['one', 'two']);
		expect(t.memory.messages('team:av')?.info?.room.id).toBe('team:av');
		t.memory.remember('room:unknown', { messages: ['x'] }); // never opened: nothing kept
		expect(t.memory.has('room:unknown')).toBe(false);
	});
});

describe('warming', () => {
	it('asks once, not again while it is fresh, and never twice at the same time', async () => {
		const t = setup();
		t.hub.set('team:av', { label: 'AV', messages: [] });
		t.memory.warm('team:av');
		t.memory.warm('team:av');
		await t.settle();
		t.memory.warm('team:av');
		expect(t.calls).toHaveLength(1);
		t.tick(WARM_MS + 1);
		t.memory.warm('team:av');
		expect(t.calls).toHaveLength(2);
	});

	it('only ever sends a GET to the messages door', async () => {
		const seen: { url: string; method: string }[] = [];
		const memory = createRoomMemory<Reply>({
			fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
				seen.push({ url: String(input), method: init?.method ?? 'GET' });
				return new Response('{}', { status: 404 });
			}) as typeof fetch,
			now: () => 0,
			onFresh: () => {},
			onGone: () => {}
		});
		memory.warm('team:av');
		await memory.open('room:1', true);
		expect(seen.map((s) => s.method)).toEqual(['GET', 'GET']);
		expect(seen.every((s) => s.url.startsWith('/my/chat/api?room='))).toBe(true);
	});

	it('keeps a bounded number of rooms', async () => {
		const t = setup();
		for (let i = 0; i < MAX_ROOMS + 5; i++) {
			t.hub.set(`room:${i}`, { label: `R${i}`, messages: [] });
			await t.memory.open(`room:${i}`, true);
		}
		expect(t.memory.size()).toBe(MAX_ROOMS);
		expect(t.memory.has('room:0')).toBe(false);
	});
});

describe('unsent words', () => {
	it('what was typed in this tab wins over the draft that came with the copy', async () => {
		const t = setup();
		t.hub.set('team:av', { label: 'AV', messages: [], draft: 'old words' });
		const first = await t.memory.open('team:av', true);
		expect((first as RoomPageLike).room.draft).toBe('old words');
		t.memory.draft('team:av', 'newer words');
		t.tick(60_000);
		expect(((await t.memory.open('team:av', true)) as RoomPageLike).room.draft).toBe('newer words');
		t.memory.draft('team:av', ''); // sent
		t.tick(60_000);
		expect(((await t.memory.open('team:av', true)) as RoomPageLike).room.draft).toBe('');
		await t.settle();
		expect(t.fresh).toEqual([]); // a draft alone is never "the page changed"
	});
});

describe('whose memory it is', () => {
	it('a different person drops every room and draft', async () => {
		const t = setup();
		t.memory.own('p1');
		t.hub.set('team:av', { label: 'AV', messages: ['one'] });
		await t.memory.open('team:av', true);
		t.memory.draft('team:av', 'words');
		t.memory.own('p1');
		expect(t.memory.size()).toBe(1);
		t.memory.own('p2');
		expect(t.memory.size()).toBe(0);
		expect(t.memory.messages('team:av')).toBeNull();
		t.tick(60_000);
		expect(((await t.memory.open('team:av', true)) as RoomPageLike).room.draft).toBe('');
	});

	it('an answer that lands after the person changed is not kept', async () => {
		const t = setup();
		t.memory.own('p1');
		t.hub.set('team:av', { label: 'AV', messages: ['one'] });
		t.pause();
		t.memory.warm('team:av');
		t.memory.own('p2');
		t.resume();
		await t.settle();
		await t.settle();
		expect(t.memory.has('team:av')).toBe(false);
	});
});
