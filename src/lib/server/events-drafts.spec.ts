// Event drafts (wave 2.6, decision 2): a draft event is "not shown to the team yet". It must
// never reach a volunteer through any reader: the team list, search, For you, Needs you, the
// calendar feed, supervision crews, or a place taken on it. Only the managers' page asks for
// drafts. Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import type { AnyRole } from '#lib/capabilities.js';
import {
	ALL_DAY,
	cleanEventInput,
	copyInput,
	endAfter,
	eventViews,
	type EventInput
} from '#lib/events.js';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	assignPlace,
	copyEvent,
	crewsBetween,
	eventsForQueue,
	getEvent,
	listEvents,
	myUpcomingEvents,
	placesGivenTo,
	publishEvent,
	saveEvent,
	shortEvents,
	takePlace
} from './events';
import { FOR_YOU_SOURCES, type ForYouViewer } from './for-you';
import { INDEXERS } from './search/indexers';

const TODAY = '2026-12-03';
let db: ReturnType<typeof memoryD1>;

const input = (over: Partial<EventInput> = {}): EventInput => ({
	team: 'creative',
	title: 'Carol night',
	date: '2026-12-10',
	start: '18:00',
	endTime: '19:30',
	place: 'Sanctuary',
	notes: '',
	roles: [{ id: '', name: 'Photos', needs: 2, jobKey: null }],
	...over
});

async function add(over: Partial<EventInput> = {}) {
	const r = await saveEvent(db, null, input(over), 'Jordan');
	if (!r.ok) throw new Error(r.problem);
	return r.event;
}

const form = (fields: [string, string][]) => {
	const f = new FormData();
	for (const [k, v] of fields) f.append(k, v);
	return f;
};

beforeEach(() => {
	db = memoryD1();
});

describe('the draft state', () => {
	it('an event saved with no choice is published; existing rows stay published', async () => {
		const ev = await add();
		expect(ev.draft).toBe(false);
		db.raw
			.prepare(
				`INSERT INTO events (id, team, title, date, start, created_by, created_at, updated_at)
				 VALUES ('old', 'av', 'Seeded', '2026-12-12', '10:00', 'Jordan', '2026-11-01', '2026-11-01')`
			)
			.run();
		expect((await getEvent(db, 'old'))!.draft).toBe(false);
		expect((await listEvents(db)).map((e) => e.id)).toContain('old');
	});

	it('Save draft stores a draft; saving an edit keeps its state unless told; Publish flips it', async () => {
		const ev = await add({ draft: true });
		expect(ev.draft).toBe(true);
		const kept = await saveEvent(db, ev.id, input({ title: 'Carol night 2' }), 'Jordan');
		expect(kept.ok && kept.event.draft).toBe(true);
		expect(await publishEvent(db, ev.id, 'Jordan')).toBe(true);
		expect((await getEvent(db, ev.id))!.draft).toBe(false);
		// Publishing twice, or a published event, changes nothing.
		expect(await publishEvent(db, ev.id, 'Jordan')).toBe(false);
		const edited = await saveEvent(db, ev.id, input({ draft: false }), 'Jordan');
		expect(edited.ok && edited.event.draft).toBe(false);
	});

	it('the form intent reads draft, publish or nothing', () => {
		const base: [string, string][] = [
			['team', 'creative'],
			['title', 'Carol night'],
			['date', '2026-12-10'],
			['start', '18:00']
		];
		const read = (extra: [string, string][]) => {
			const c = cleanEventInput(form([...base, ...extra]), ['creative']);
			if (!c.ok) throw new Error(c.problem);
			return c.input.draft;
		};
		expect(read([['intent', 'draft']])).toBe(true);
		expect(read([['intent', 'publish']])).toBe(false);
		expect(read([])).toBeUndefined();
	});
});

describe('a draft never reaches a volunteer', () => {
	const member: AnyRole[] = ['volunteer', 'creative:member'];

	it('the team list leaves it out, the managers list asks for it', async () => {
		const live = await add({ title: 'Live one' });
		const draft = await add({ title: 'Draft one', draft: true });
		const team = await listEvents(db, { teams: ['creative'] });
		expect(team.map((e) => e.id)).toEqual([live.id]);
		const mgr = await listEvents(db, { teams: ['creative'], includeDrafts: true });
		expect(mgr.map((e) => e.id).sort()).toEqual([live.id, draft.id].sort());
		// Even handed a draft, the views never show it.
		expect(eventViews(mgr, '', TODAY).upcoming.map((e) => e.id)).toEqual([live.id]);
	});

	it('taking a place on a draft is refused, and reads as "not on the list"', async () => {
		const draft = await add({ draft: true });
		const r = await takePlace(db, draft.id, draft.roles[0].id, 'Sam Placeholder', TODAY);
		expect(r).toEqual({ ok: false, reason: 'missing' });
		expect((await getEvent(db, draft.id))!.roles[0].places).toHaveLength(0);
		// Once published the same call works.
		await publishEvent(db, draft.id, 'Jordan');
		expect((await takePlace(db, draft.id, draft.roles[0].id, 'Sam Placeholder', TODAY)).ok).toBe(
			true
		);
	});

	it('a manager cannot put someone on a draft either (publish first)', async () => {
		const draft = await add({ draft: true });
		const r = await assignPlace(
			db,
			draft.id,
			draft.roles[0].id,
			'Pat Placeholder',
			'Jordan',
			TODAY
		);
		expect(r).toEqual({ ok: false, reason: 'draft' });
	});

	it('My Sundays and the calendar feed (myUpcomingEvents) and "You\'re on" skip it', async () => {
		const draft = await add({ draft: true });
		// A place on it from before it became a draft (a published event moved back is not a
		// feature, but the readers must still hold).
		db.raw
			.prepare(
				`INSERT INTO event_assignments (id, event_id, role_id, person, source, added_by, at)
				 VALUES ('a1', ?, ?, 'Sam Placeholder', 'assigned', 'Jordan', '2026-12-02')`
			)
			.run(draft.id, draft.roles[0].id);
		expect(await myUpcomingEvents(db, 'Sam Placeholder', TODAY)).toEqual([]);
		expect(await placesGivenTo(db, 'Sam Placeholder', TODAY)).toEqual([]);
		await publishEvent(db, draft.id, 'Jordan');
		expect(await myUpcomingEvents(db, 'Sam Placeholder', TODAY)).toHaveLength(1);
		expect(await placesGivenTo(db, 'Sam Placeholder', TODAY)).toHaveLength(1);
	});

	it('supervision crews leave a draft out', async () => {
		const draft = await add({ draft: true });
		db.raw
			.prepare(
				`INSERT INTO event_assignments (id, event_id, role_id, person, source, added_by, at)
				 VALUES ('a1', ?, ?, 'Sam Placeholder', 'assigned', 'Jordan', '2026-12-02')`
			)
			.run(draft.id, draft.roles[0].id);
		expect(await crewsBetween(db, TODAY, '2026-12-31')).toEqual([]);
		await publishEvent(db, draft.id, 'Jordan');
		expect((await crewsBetween(db, TODAY, '2026-12-31')).map((c) => c.id)).toEqual([draft.id]);
	});

	it('Needs you and the crew count ignore a draft', async () => {
		await add({ draft: true });
		expect(await eventsForQueue(db, ['coordinator'], TODAY)).toEqual([]);
		expect(await shortEvents(db, ['coordinator'], false, TODAY, '2026-12-31')).toEqual([]);
		const live = await add({ title: 'Live one' });
		expect((await eventsForQueue(db, ['coordinator'], TODAY)).map((e) => e.id)).toEqual([live.id]);
	});

	it('search does not index a draft (the event indexer)', async () => {
		await add({ title: 'Hidden carols', draft: true });
		await add({ title: 'Shown carols' });
		const indexer = INDEXERS.find((i) => i.source === 'events')!;
		const units = await indexer.build(db as unknown as D1Database, { today: TODAY });
		expect(units.map((u) => u.title)).toEqual(['Shown carols']);
	});

	it('For you (event and event-crew) leave a draft out', async () => {
		const draft = await add({ title: 'Hidden carols', draft: true });
		db.raw
			.prepare(
				`INSERT INTO event_assignments (id, event_id, role_id, person, source, added_by, at)
				 VALUES ('a1', ?, ?, 'Sam Placeholder', 'assigned', 'Jordan', '2026-12-02')`
			)
			.run(draft.id, draft.roles[0].id);
		const viewer = (roles: AnyRole[]): ForYouViewer => ({
			rota: 'Sam Placeholder',
			roles,
			today: TODAY,
			now: `${TODAY}T12:00:00.000Z`
		});
		const load = async (kind: string, roles: AnyRole[]) => {
			const src = FOR_YOU_SOURCES.find((s) => s.kind === kind)!;
			return src.load(db as unknown as D1Database, viewer(roles), {} as never);
		};
		const memberRoles: AnyRole[] = ['volunteer', 'creative:member'];
		expect(await load('event', memberRoles)).toEqual([]);
		expect(await load('event-crew', ['coordinator'])).toEqual([]);
		await publishEvent(db, draft.id, 'Jordan');
		// Published: the manager's crew row appears (a place is still open).
		expect((await load('event-crew', ['coordinator'])).length).toBe(1);
		expect((await load('event', memberRoles)).length).toBeGreaterThan(0);
	});
});

describe('copy and duration chips', () => {
	it('a copy is a draft on the new day with the roles and counts, nobody on them', async () => {
		const ev = await add({
			roles: [
				{ id: '', name: 'Photos', needs: 2, jobKey: null },
				{ id: '', name: 'Sound', needs: 1, jobKey: 'sound' }
			]
		});
		await assignPlace(db, ev.id, ev.roles[0].id, 'Pat Placeholder', 'Jordan', TODAY);
		const r = await copyEvent(db, ev.id, '2026-12-17', 'Jordan');
		expect(r.ok).toBe(true);
		if (!r.ok) return;
		expect(r.event.id).not.toBe(ev.id);
		expect(r.event.draft).toBe(true);
		expect(r.event.date).toBe('2026-12-17');
		expect(r.event.roles.map((x) => [x.name, x.needs, x.jobKey, x.places.length])).toEqual([
			['Photos', 2, null, 0],
			['Sound', 1, 'sound', 0]
		]);
		// The source is untouched, and the copy is not visible to the team.
		expect((await getEvent(db, ev.id))!.roles[0].places).toHaveLength(1);
		expect((await listEvents(db)).map((e) => e.id)).toEqual([ev.id]);
		expect(await copyEvent(db, 'nope', '2026-12-17', 'Jordan')).toEqual({
			ok: false,
			problem: 'missing'
		});
	});

	it('copyInput clears ids so the roles are new', async () => {
		const ev = await add();
		expect(copyInput(ev, '2026-12-17').roles.every((r) => r.id === '')).toBe(true);
	});

	it('endAfter adds the minutes, stops at the end of the day, and needs a start', () => {
		expect(endAfter('18:00', 60)).toBe('19:00');
		expect(endAfter('18:30', 120)).toBe('20:30');
		expect(endAfter('22:30', 180)).toBe('23:59');
		expect(endAfter('23:59', 60)).toBeNull();
		expect(endAfter('', 60)).toBeNull();
		expect(endAfter('9pm', 60)).toBeNull();
		expect(ALL_DAY.start < ALL_DAY.end).toBe(true);
	});
});
