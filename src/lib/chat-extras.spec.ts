// The tab's memory of what a room shows around its messages. Placeholder rooms and data only.
import { describe, expect, it } from 'vitest';
import { createExtras, EXTRAS_AGE_MS, EXTRAS_MAX, extrasUrls } from './chat-extras';

function harness(answers: Record<string, unknown>) {
	let now = 1_000;
	const calls: { url: string; method: string }[] = [];
	const status: Record<string, number> = {};
	const extras = createExtras({
		now: () => now,
		fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
			const url = String(input);
			calls.push({ url, method: init?.method ?? 'GET' });
			const code = status[url] ?? (url in answers ? 200 : 404);
			return new Response(JSON.stringify(answers[url] ?? {}), { status: code });
		}) as typeof fetch
	});
	return { extras, calls, answers, status, tick: (ms: number) => (now += ms) };
}

const A = extrasUrls('room:1');
const B = extrasUrls('room:2');

describe('room extras', () => {
	it('paints from the last answer and still asks the hub again', async () => {
		const h = harness({ [A.hub]: { v: 1 } });
		expect(h.extras.peek(A.hub)).toBeNull();
		expect(await h.extras.load(A.hub)).toEqual({ v: 1 });
		h.answers[A.hub] = { v: 2 };
		expect(h.extras.peek(A.hub)).toEqual({ v: 1 }); // the first paint
		expect(await h.extras.load(A.hub)).toEqual({ v: 2 }); // then the hub's answer
		expect(h.extras.peek(A.hub)).toEqual({ v: 2 });
		expect(h.calls).toHaveLength(2);
	});

	it('makes one request for an address asked twice at once', async () => {
		const h = harness({ [A.people]: { groups: [] } });
		const [a, b] = await Promise.all([h.extras.load(A.people), h.extras.load(A.people)]);
		expect(a).toEqual(b);
		expect(h.calls).toHaveLength(1);
	});

	it('gets a room ready with GETs only, and not twice in a row', async () => {
		const h = harness({ [B.hub]: { v: 1 }, [B.people]: { groups: [] }, [B.pins]: { pins: [] } });
		h.extras.warm('room:2');
		await new Promise((r) => setTimeout(r, 0));
		h.extras.warm('room:2');
		await new Promise((r) => setTimeout(r, 0));
		expect(h.calls.map((c) => c.url).sort()).toEqual([B.hub, B.people, B.pins].sort());
		expect(h.calls.every((c) => c.method === 'GET')).toBe(true);
		expect(h.extras.peek(B.hub)).toEqual({ v: 1 });
	});

	it('gets the cards ready with the people, and asks for each person once', async () => {
		const people = { groups: [{ people: [{ pid: 'p1' }, { pid: 'p2' }] }] };
		const h = harness({
			[B.hub]: {},
			[B.people]: people,
			'/my/chat/people?cards=p1,p2': { cards: { p1: { level: 1 }, p2: { level: 3 } } }
		});
		h.extras.warm('room:2');
		await new Promise((r) => setTimeout(r, 5));
		expect(h.extras.cards()).toEqual({ p1: { level: 1 }, p2: { level: 3 } });
		const before = h.calls.length;
		await h.extras.ensureCards(['p1', 'p2']);
		expect(h.calls.length).toBe(before);
	});

	it('drops a copy the hub now refuses', async () => {
		const h = harness({ [A.hub]: { v: 1 } });
		await h.extras.load(A.hub);
		h.status[A.hub] = 404;
		expect(await h.extras.load(A.hub)).toBeNull();
		expect(h.extras.peek(A.hub)).toBeNull();
	});

	it('keeps a copy through a failed request', async () => {
		const h = harness({ [A.hub]: { v: 1 } });
		await h.extras.load(A.hub);
		h.status[A.hub] = 503;
		expect(await h.extras.load(A.hub)).toBeNull();
		expect(h.extras.peek(A.hub)).toEqual({ v: 1 });
	});

	it('empties everything when the person changes, cards included', async () => {
		const h = harness({ [A.hub]: { v: 1 } });
		h.extras.own('p1');
		await h.extras.load(A.hub);
		h.answers['/my/chat/people?cards=p9'] = { cards: { p9: { level: 2 } } };
		await h.extras.ensureCards(['p9']);
		expect(h.extras.cards()).toEqual({ p9: { level: 2 } });
		h.extras.own('p1');
		expect(h.extras.size()).toBe(1);
		h.extras.own('p2');
		expect(h.extras.size()).toBe(0);
		expect(h.extras.cards()).toEqual({});
	});

	it('keeps what was got ready before the first room named the person', async () => {
		const h = harness({ [A.hub]: { v: 1 } });
		await h.extras.load(A.hub);
		h.extras.own('p1');
		expect(h.extras.peek(A.hub)).toEqual({ v: 1 });
	});

	it('does not keep an answer that lands after the person changed', async () => {
		const h = harness({ [A.hub]: { v: 1 } });
		h.extras.own('p1');
		const going = h.extras.load(A.hub);
		h.extras.own('p2');
		expect(await going).toBeNull();
		expect(h.extras.peek(A.hub)).toBeNull();
	});

	it('forgets old copies and stays bounded', async () => {
		const answers: Record<string, unknown> = {};
		for (let i = 0; i < EXTRAS_MAX + 5; i++) answers[extrasUrls(`room:${i}`).hub] = { i };
		const h = harness(answers);
		for (const url of Object.keys(answers)) await h.extras.load(url);
		expect(h.extras.size()).toBe(EXTRAS_MAX);
		h.tick(EXTRAS_AGE_MS + 1);
		expect(h.extras.peek(extrasUrls(`room:${EXTRAS_MAX}`).hub)).toBeNull();
	});
});
