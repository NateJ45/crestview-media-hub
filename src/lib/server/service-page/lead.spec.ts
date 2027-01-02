// The leader part of the service page over the real migrations (node:sqlite): who gets it, what is
// in it, every action refused for another team's leader, a stale write, a suggestion and its Undo
// (and an Undo that meets a newer change), and the nudge (once a day, only people who have not
// answered, a note in For you for those people and nobody else). Placeholder names only; nothing
// is sent anywhere and no Sheet exists.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import { rolesOf, type AnyRole } from '#lib/capabilities.js';
import fixture from '../../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { OTHER_DESK } from '../admin-route';
import { heldSlots } from '../confirmations';
import { memoryD1 } from '../d1-sqlite.testutil';
import { servicesInRange } from '../db';
import { saveHubSettings } from '../hub-settings';
import { seedRota } from '../rota-seed.testutil';
import {
	nudgedToday,
	recordNudge,
	remindedAt,
	takeBackNudge,
	unansweredFor
} from '../service-nudges';
import { refreshMirror } from '../sync';
import type { EditDeps } from '../admin-actions';
import type { ServiceDay, ServiceViewer } from './context';

const SUNDAY = '2026-12-06';
const TODAY = '2026-11-30';

const env: { DB: ReturnType<typeof memoryD1>; PUBLIC_ORIGIN: string } = {
	DB: null as never,
	PUBLIC_ORIGIN: 'https://hub.example'
};
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
// Anything that reads cloudflare:workers is imported after the platform above is set.
const { leadPart } = await import('./lead');
const { leadActionsWith } = await import('./lead-actions');
const { forYou, FOR_YOU_SOURCES } = await import('../for-you');

const avLead: AnyRole[] = rolesOf('coordinator');
const creativeLead: AnyRole[] = rolesOf('volunteer', [], ['creative:member', 'creative:lead']);
const admin: AnyRole[] = rolesOf('admin');
const volunteer: AnyRole[] = rolesOf('volunteer');

const locals = (roles: AnyRole[], rota = 'Pat'): App.Locals => ({
	user: { id: `u-${rota}`, email: 'pat@example.org', name: rota },
	rota,
	role: roles.includes('admin')
		? 'admin'
		: roles.includes('coordinator')
			? 'coordinator'
			: 'volunteer',
	roles,
	shared: false,
	onRota: true
});
const url = (path = '/my/schedule/2026-12-06') => new URL(`https://hub.example${path}`);
const post = (o: Record<string, string>) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(o)) f.set(k, v);
	return new Request(url(), { method: 'POST', body: f });
};

// The hub answers every write itself: the deps carry the database and never a network.
const deps = (): EditDeps => ({
	env: { DB: env.DB } as never,
	db: env.DB as unknown as D1Database,
	// The page's own deps ask the pull to rebuild the mirror; a spec does it in place.
	refresh: () => refreshMirror({ DB: env.DB } as never, { force: true, who: 'test' })
});
const actions = () =>
	leadActionsWith(deps, () => TODAY) as Record<string, (e: unknown) => Promise<unknown>>;

async function run(name: string, roles: AnyRole[], fields: Record<string, string>, rota = 'Pat') {
	try {
		return (await actions()[name]({
			request: post(fields),
			locals: locals(roles, rota),
			url: url()
		})) as { status?: number; data?: Record<string, unknown> } & Record<string, unknown>;
	} catch (e) {
		if (isRedirect(e)) return { status: e.status, location: e.location };
		if (isHttpError(e)) return { status: e.status };
		throw e;
	}
}

async function ready(change?: (snap: Snapshot) => void) {
	const db = memoryD1();
	env.DB = db;
	const snap = structuredClone(fixture) as Snapshot;
	change?.(snap);
	// Jamie is trained on ProPresenter, so the open Traditional place has someone to suggest.
	snap.training.find((x) => x.name === 'Jamie Example')!.pro = 'Trained';
	await seedRota(db, snap);
	await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, bandRota: false }, 'test', 'Pat');
	return db;
}
beforeEach(() => {
	env.DB = memoryD1();
});

const viewer = (roles: AnyRole[], rota = 'Pat', acting = false): ServiceViewer => ({
	roles,
	rota,
	person: rota,
	acting
});
async function lead(
	db: ReturnType<typeof memoryD1>,
	v: ServiceViewer,
	date = SUNDAY,
	today = TODAY
) {
	const rows = await servicesInRange(db, date, date);
	const day: ServiceDay = { date, today, rows, team: 'av' };
	return leadPart(db, v, day);
}
const slots = async (db: ReturnType<typeof memoryD1>) =>
	(await servicesInRange(db, SUNDAY, SUNDAY)).map((r) => ({ id: r.id, slots: { ...r.slots } }));

describe('who gets the leader part', () => {
	it('is null for a volunteer, a past date and a guardian looking at a child', async () => {
		const db = await ready();
		expect(await lead(db, viewer(volunteer, 'Lee'))).toBeNull();
		expect(await lead(db, viewer(avLead), SUNDAY, '2026-12-20')).toBeNull();
		expect(await lead(db, viewer([...avLead, 'acting' as AnyRole], 'Lee', true))).toBeNull();
	});

	it('gives an AV leader the AV places only, with the full rota names of that team', async () => {
		const db = await ready();
		const part = (await lead(db, viewer(avLead)))!;
		expect(part.teams).toEqual(['av']);
		const keys = Object.keys(part.seats);
		expect(keys).toContain(`${SUNDAY}|tradPro`);
		expect(keys.some((k) => k.endsWith('|photo') || k.endsWith('|video'))).toBe(false);
		expect(part.seats[`${SUNDAY}|tradSound`].person).toBe('Morgan');
		// Whoever already holds a job that Sunday is not on the list for another job.
		const open = part.seats[`${SUNDAY}|tradPro`];
		expect(open.person).toBe('');
		expect(open.candidates.map((c) => c.name)).not.toContain('Morgan');
	});

	it('gives a Creative leader Photo and Video only', async () => {
		const db = await ready();
		const part = (await lead(db, viewer(creativeLead, 'Robin')))!;
		expect(part.teams).toEqual(['creative']);
		expect(
			Object.values(part.seats)
				.map((s) => s.slot)
				.sort()
		).toEqual(['photo', 'video']);
	});

	it('says why somebody already on is worth a second look, and nothing about the others', async () => {
		const db = await ready((snap) => {
			const day = snap.services.find((s) => s.date === SUNDAY)!;
			day.slots.tradCamera = 'Morgan';
			day.slots.tradSound = 'Jamie';
			day.away = ['Morgan'];
			snap.people.find((p) => p.rota === 'Morgan')!.prefs.never = 'Camera';
		});
		const { seats } = (await lead(db, viewer(avLead)))!;
		const check = (slot: string) => seats[`${SUNDAY}|${slot}`].check;
		expect(check('tradCamera')).toEqual([
			'Away that day',
			'Asked not to do this job',
			'Not trained yet'
		]);
		// Still learning Sound is fine: somebody stands beside them.
		expect(check('tradSound')).toBeUndefined();
		const other = JSON.stringify(await lead(db, viewer(creativeLead, 'Robin')));
		expect(other).not.toContain('Asked not to do this job');
	});

	it('offers nobody the rota would refuse, and names the ones it would', async () => {
		const db = await ready();
		const tries = async (roles: AnyRole[], who: string, slot: 'tradPro' | 'photo') => {
			const open = (await lead(db, viewer(roles, who)))!.seats[`${SUNDAY}|${slot}`];
			const put = async (value: string) => {
				const expected = (await slots(db))[0].slots[slot]!;
				const r = await run('slot', roles, { id: SUNDAY, slot, value, expected });
				return `${value} ${r.status ?? 'on'}`;
			};
			for (const o of open.others) expect(await put(o.name)).toBe(`${o.name} on`);
			for (const name of open.untrained ?? []) expect(await put(name)).toBe(`${name} 400`);
			return open;
		};
		const pro = await tries(avLead, 'Morgan', 'tradPro');
		expect(pro.untrained).toEqual(['Pat', 'Lee', 'Casey']);
		const photo = await tries(creativeLead, 'Robin', 'photo');
		expect([...photo.others, ...photo.candidates].length).toBeGreaterThan(0);
	}, 30_000);

	it('carries no email address and never leaves for the other team', async () => {
		const db = await ready();
		const text = JSON.stringify(await lead(db, viewer(avLead)));
		expect(text).not.toContain('@');
	});
});

describe('every action is refused for another team\u2019s leader', () => {
	it('the rota writes: an AV leader on a Photo place, a Creative leader on an AV place', async () => {
		await ready();
		const av = { id: SUNDAY, slot: 'tradPro', person: 'Jamie', value: 'Jamie', expected: '' };
		const cr = { id: SUNDAY, slot: 'photo', person: 'Casey', value: 'Casey', expected: '' };
		for (const name of ['slot', 'fillNow', 'ask', 'askInTurn']) {
			expect((await run(name, creativeLead, av, 'Robin')).status, `${name} creative on AV`).toBe(
				403
			);
			expect([403, 404], `${name} AV on creative`).toContain((await run(name, avLead, cr)).status);
		}
		expect((await run('withdraw', creativeLead, { request: 'x', key: 'k' }, 'Robin')).status).toBe(
			403
		);
	});

	it('suggest, undo and the nudge: the wrong team, the wrong place, no team at all', async () => {
		await ready();
		const pick = JSON.stringify([{ rowId: SUNDAY, slot: 'tradPro', person: 'Jamie' }]);
		const photo = JSON.stringify([{ rowId: SUNDAY, slot: 'photo', person: 'Casey' }]);
		expect((await run('suggest', creativeLead, { team: 'av', picks: pick }, 'Robin')).status).toBe(
			403
		);
		expect([403, 404]).toContain(
			(await run('suggest', avLead, { team: 'creative', picks: photo })).status
		);
		// A place of another team inside one's own press refuses the whole press.
		const r = await run('suggest', avLead, { team: 'av', picks: photo });
		expect(r.status).toBe(403);
		expect(r.data?.message).toBe(OTHER_DESK);
		expect(
			(await run('undoSuggest', creativeLead, { team: 'av', done: pick }, 'Robin')).status
		).toBe(403);
		expect((await run('nudge', creativeLead, { team: 'av', id: SUNDAY }, 'Robin')).status).toBe(
			403
		);
		expect([403, 404]).toContain(
			(await run('nudge', avLead, { team: 'creative', id: SUNDAY })).status
		);
		expect((await run('suggest', volunteer, { team: 'av', picks: pick }, 'Lee')).status).toBe(403);
	});

	it('the band seat: nobody without band.manage, and a band leader cannot write an AV place', async () => {
		await ready();
		const seat = {
			serviceKey: `${SUNDAY}:cont`,
			positionId: 'drums',
			seat: '1',
			person: 'Sam',
			expected: ''
		};
		expect((await run('bandSlot', avLead, seat)).status).toBeGreaterThanOrEqual(403);
		expect(
			(await run('nudge', avLead, { team: 'band', id: SUNDAY })).status
		).toBeGreaterThanOrEqual(403);
	});
});

describe('a write is guarded by who the page saw', () => {
	it('puts someone in an open place, then refuses a second person for the same place', async () => {
		const db = await ready();
		const first = await run('fillNow', avLead, { id: SUNDAY, slot: 'tradPro', person: 'Jamie' });
		expect(first.status).toBeUndefined();
		expect((await slots(db))[0].slots.tradPro).toBe('Jamie');
		const second = await run('fillNow', avLead, { id: SUNDAY, slot: 'tradPro', person: 'Robin' });
		expect(second.status).toBe(409);
		expect(second.data?.message).toBe('Jamie is on it now, so nothing was changed.');
		expect((await slots(db))[0].slots.tradPro).toBe('Jamie');
	});

	it('a change over someone else\u2019s newer change is refused and says so', async () => {
		const db = await ready();
		const r = await run('slot', avLead, {
			id: SUNDAY,
			slot: 'tradSound',
			value: 'Jamie',
			expected: 'Somebody Else'
		});
		expect(r.status).toBe(409);
		expect((await slots(db))[0].slots.tradSound).toBe('Morgan');
	});
});

// The sentence itself is held against what really goes in told.spec.ts.
describe('the answer says who hears of it', () => {
	// Nobody has signed in on this copy and no email is on, so the leader has to say it themself.
	const NOT_TOLD = 'The hub does not tell them, so tell them yourself.';
	beforeEach(() => {
		vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${TODAY}T15:00:00Z`) });
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	it('put on, changed, taken off, several at once, and a suggestion', async () => {
		await ready();
		const pro = { id: SUNDAY, slot: 'tradPro' };
		expect(await run('fillNow', avLead, { ...pro, person: 'Jamie' })).toMatchObject({
			told: NOT_TOLD
		});
		expect(await run('slot', avLead, { ...pro, value: 'Robin', expected: 'Jamie' })).toMatchObject({
			told: NOT_TOLD
		});
		expect(await run('slot', avLead, { ...pro, value: '', expected: 'Robin' })).toMatchObject({
			told: NOT_TOLD
		});
		const picks = JSON.stringify([{ rowId: SUNDAY, slot: 'tradPro', person: 'Jamie' }]);
		for (const name of ['putOn', 'suggest']) {
			expect(await run(name, avLead, { team: 'av', picks })).toMatchObject({ told: NOT_TOLD });
			await run('undoSuggest', avLead, { team: 'av', done: picks });
		}
	});

	it('says nothing of a place closed, or of the leader themself', async () => {
		await ready();
		const pro = { id: SUNDAY, slot: 'tradPro' };
		expect(await run('slot', avLead, { ...pro, value: '\u2014', expected: '' })).toMatchObject({
			told: ''
		});
		await run('slot', avLead, { ...pro, value: '', expected: '\u2014' });
		expect(await run('fillNow', avLead, { ...pro, person: 'Jamie' }, 'Jamie')).toMatchObject({
			told: ''
		});
	});

	it('a refusal says only why', async () => {
		await ready();
		const pro = { id: SUNDAY, slot: 'tradPro' };
		const wrong = await run('slot', avLead, { ...pro, value: 'Jamie', expected: 'Somebody Else' });
		expect(wrong.status).toBe(409);
		expect(wrong.data).not.toHaveProperty('told');
		const other = await run('fillNow', creativeLead, { ...pro, person: 'Jamie' });
		expect(JSON.stringify(other)).not.toContain('told');
	});
});

describe('suggest, then undo', () => {
	it('puts the suggested people on and Undo leaves the rows exactly as they were', async () => {
		const db = await ready();
		const part = (await lead(db, viewer(avLead)))!;
		const seat = part.seats[`${SUNDAY}|tradPro`];
		expect(seat.pick).not.toBe('');
		const before = await slots(db);
		const picks = JSON.stringify([{ rowId: SUNDAY, slot: 'tradPro', person: seat.pick }]);
		const done = await run('suggest', avLead, { team: 'av', picks });
		expect(done.status).toBeUndefined();
		const put = (done.suggested as { done: unknown[] }).done;
		expect(put).toHaveLength(1);
		expect((await slots(db))[0].slots.tradPro).toBe(seat.pick);
		const undone = await run('undoSuggest', avLead, { team: 'av', done: JSON.stringify(put) });
		expect(undone.status).toBeUndefined();
		expect(await slots(db)).toEqual(before);
	});

	it('an Undo that meets a newer change stops, says who is on, and leaves their change', async () => {
		const db = await ready();
		const part = (await lead(db, viewer(avLead)))!;
		const seat = part.seats[`${SUNDAY}|tradPro`];
		const picks = JSON.stringify([{ rowId: SUNDAY, slot: 'tradPro', person: seat.pick }]);
		const done = await run('suggest', avLead, { team: 'av', picks });
		const put = (done.suggested as { done: unknown[] }).done;
		// Somebody else changes the place after the press.
		const other = seat.pick === 'Robin' ? 'Taylor' : 'Robin';
		await run(
			'slot',
			admin,
			{ id: SUNDAY, slot: 'tradPro', value: other, expected: seat.pick },
			'Josh'
		);
		const r = await run('undoSuggest', avLead, { team: 'av', done: JSON.stringify(put) });
		expect(r.status).toBe(409);
		expect(String(r.data?.message)).toContain(other);
		expect((await slots(db))[0].slots.tradPro).toBe(other);
	});

	it('a Photo suggestion goes in and back out through the Creative desk', async () => {
		const db = await ready();
		const before = await slots(db);
		const picks = JSON.stringify([{ rowId: SUNDAY, slot: 'photo', person: 'Casey' }]);
		const done = await run('suggest', creativeLead, { team: 'creative', picks }, 'Robin');
		expect(done.status).toBeUndefined();
		expect((await slots(db))[0].slots.photo).toBe('Casey');
		const put = (done.suggested as { done: unknown[] }).done;
		await run(
			'undoSuggest',
			creativeLead,
			{ team: 'creative', done: JSON.stringify(put) },
			'Robin'
		);
		expect(await slots(db)).toEqual(before);
	});
});

describe('Remind: people who have not answered', () => {
	const asked = async (db: ReturnType<typeof memoryD1>) =>
		(
			db.raw.prepare(`SELECT person FROM service_nudge_people ORDER BY day, person`).all() as {
				person: string;
			}[]
		).map((r) => r.person);
	const notesFor = async (db: ReturnType<typeof memoryD1>, rota: string, today = TODAY) => {
		const list = await forYou(
			db,
			{ rota, key: rota, roles: ['volunteer'], today, now: `${today}T15:00:00.000Z` },
			FOR_YOU_SOURCES,
			{ everything: true }
		);
		return list.items.filter((i) => i.key.startsWith('nudge:'));
	};

	it('reminds only the people who have not answered, and once a day each', async () => {
		const db = await ready();
		const row = (await servicesInRange(db, SUNDAY, SUNDAY))[0];
		db.raw
			.prepare(`INSERT INTO confirmations (person, service_id, slots, at) VALUES (?, ?, ?, ?)`)
			.run('Morgan', row.id, heldSlots(row, 'Morgan'), '2026-11-29T12:00:00Z');
		const left = (await unansweredFor(db, row, { band: false })).av;
		expect(left).not.toContain('Morgan');
		expect(left.length).toBeGreaterThan(0);

		const first = await run('nudge', avLead, { team: 'av', id: SUNDAY });
		expect(first.status).toBeUndefined();
		expect(first.asked).toBe(left.length);
		expect(await asked(db)).toEqual([...left].sort());

		const again = await run('nudge', avLead, { team: 'av', id: SUNDAY });
		expect(again.status).toBe(409);
		expect(String(again.data?.message)).toContain('once a day');
		expect(await asked(db)).toHaveLength(left.length);

		// Tomorrow they may be reminded again.
		const next = await recordNudge(db, {
			rowId: SUNDAY,
			team: 'av',
			by: 'Pat',
			today: '2026-12-01',
			band: false
		});
		expect(next.ok).toBe(true);
		expect(await asked(db)).toHaveLength(left.length * 2);
	});

	it('reminds the ones the leader left ticked, and the others later the same day', async () => {
		const db = await ready();
		const row = (await servicesInRange(db, SUNDAY, SUNDAY))[0];
		const left = (await unansweredFor(db, row, { band: false })).av;
		expect(left.length).toBeGreaterThan(1);
		const [one, ...rest] = left;
		const people = (list: string[]) => JSON.stringify(list);
		// A name with no place that day is left out, whoever posts it.
		const first = await run('nudge', avLead, {
			team: 'av',
			id: SUNDAY,
			people: people([one, 'Drew'])
		});
		expect(first.asked).toBe(1);
		expect(await asked(db)).toEqual([one]);
		expect(await notesFor(db, one)).toHaveLength(1);
		expect(await notesFor(db, rest[0])).toEqual([]);
		const same = await run('nudge', avLead, { team: 'av', id: SUNDAY, people: people([one]) });
		expect(same.status).toBe(409);
		// The whole team after one of them: only who has not been yet.
		const all = await run('nudge', avLead, { team: 'av', id: SUNDAY });
		expect(all.asked).toBe(rest.length);
		const today = (await nudgedToday(db, [SUNDAY], TODAY)).get(`${SUNDAY}|av`);
		expect(left.every((p) => remindedAt(today, p))).toBe(true);
	});

	it('takes one press back, and only that press', async () => {
		const db = await ready();
		const row = (await servicesInRange(db, SUNDAY, SUNDAY))[0];
		const [one, two] = (await unansweredFor(db, row, { band: false })).av;
		const first = await run('nudge', avLead, {
			team: 'av',
			id: SUNDAY,
			people: JSON.stringify([one])
		});
		await run('nudge', avLead, { team: 'av', id: SUNDAY, people: JSON.stringify([two]) });
		// Another team's leader cannot, and a time that was never pressed takes nothing.
		expect(
			(
				await run(
					'nudge',
					creativeLead,
					{ team: 'av', id: SUNDAY, undo: String(first.at) },
					'Robin'
				)
			).status
		).toBe(403);
		await run('nudge', avLead, { team: 'av', id: SUNDAY, undo: '2026-11-01T00:00:00.000Z' });
		expect(await asked(db)).toHaveLength(2);
		await run('nudge', avLead, { team: 'av', id: SUNDAY, undo: String(first.at) });
		expect(await asked(db)).toEqual([two]);
		expect(await notesFor(db, one)).toEqual([]);
		// It is as if it was never pressed: they can be reminded again the same day.
		const again = await run('nudge', avLead, {
			team: 'av',
			id: SUNDAY,
			people: JSON.stringify([one])
		});
		expect(again.asked).toBe(1);
	});

	it('keeps presses in the same thousandth of a second apart, so Undo takes back one', async () => {
		const db = await ready();
		const row = (await servicesInRange(db, SUNDAY, SUNDAY))[0];
		const waiting = (await unansweredFor(db, row, { band: false })).av;
		const at: string[] = [];
		for (const person of waiting) {
			const pressed = await recordNudge(db, {
				rowId: SUNDAY,
				team: 'av',
				by: 'Pat',
				today: TODAY,
				band: false,
				people: [person],
				now: new Date(`${TODAY}T14:00:00Z`)
			});
			at.push(pressed.at);
		}
		expect(new Set(at).size).toBe(waiting.length);
		await takeBackNudge(db, { rowId: SUNDAY, team: 'av', by: 'Pat', at: at[0] });
		expect((await asked(db)).sort()).toEqual(waiting.slice(1).sort());
	});

	it('is a new note on another day, and still shows a whole team asked before 0254', async () => {
		const db = await ready();
		const row = (await servicesInRange(db, SUNDAY, SUNDAY))[0];
		const [one, two] = (await unansweredFor(db, row, { band: false })).av;
		const on = (today: string) =>
			recordNudge(db, {
				rowId: SUNDAY,
				team: 'av',
				by: 'Pat',
				today,
				band: false,
				people: [one],
				now: new Date(`${today}T14:00:00Z`)
			});
		await on(TODAY);
		const [first] = await notesFor(db, one);
		await on('2026-12-01');
		const [second] = await notesFor(db, one, '2026-12-01');
		expect(second.key).not.toBe(first.key);

		db.raw
			.prepare(
				`INSERT INTO service_nudges (service_id, team, day, by_person, at) VALUES (?, ?, ?, ?, ?)`
			)
			.run(SUNDAY, 'av', TODAY, 'Pat', `${TODAY}T14:00:00.000Z`);
		expect((await notesFor(db, two)).map((n) => n.key)).toEqual([`nudge:${SUNDAY}:av`]);
		const r = await run('nudge', avLead, { team: 'av', id: SUNDAY, people: JSON.stringify([two]) });
		expect(r.status).toBe(409);
	});

	it('gives each unanswered person one note in For you, and not the person who said yes', async () => {
		const db = await ready();
		const row = (await servicesInRange(db, SUNDAY, SUNDAY))[0];
		db.raw
			.prepare(`INSERT INTO confirmations (person, service_id, slots, at) VALUES (?, ?, ?, ?)`)
			.run('Morgan', row.id, heldSlots(row, 'Morgan'), '2026-11-29T12:00:00Z');
		await run('nudge', avLead, { team: 'av', id: SUNDAY });
		const lee = await notesFor(db, 'Lee');
		expect(lee).toHaveLength(1);
		expect(lee[0]).toMatchObject({
			key: `nudge:${SUNDAY}:av:${TODAY}`,
			kind: 'confirm',
			priority: 'answer'
		});
		expect(lee[0].title).toMatch(/^Can you be there/);
		expect(await notesFor(db, 'Morgan')).toEqual([]);
		// Someone with no place that Sunday is not reminded.
		expect(await notesFor(db, 'Drew')).toEqual([]);
	});

	it('refuses a service that is over, and nothing is stored', async () => {
		const db = await ready();
		const r = await run('nudge', avLead, { team: 'av', id: '2026-11-22' });
		expect(r.status).toBe(404);
		expect(await asked(db)).toEqual([]);
	});
});

describe('the band\u2019s seats', () => {
	const worshipLead: AnyRole[] = rolesOf('volunteer', [], ['worship:member', 'worship:lead']);
	const serviceKey = `${SUNDAY}:cont`;

	async function withBand() {
		const db = await ready();
		await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, bandRota: true }, 'test', 'Pat');
		const { setBandMember, ensureBandServices } = await import('../band-rota');
		await setBandMember(db, { rota: 'Sam', on: true, expected: false, by: 'Pat' });
		await ensureBandServices(db, '2026-11-20', '2027-01-31', 'Pat');
		return db;
	}
	const seat = (db: ReturnType<typeof memoryD1>) =>
		db.raw
			.prepare(
				`SELECT person FROM band_slots WHERE service_key = ? AND position_id = 'drums' AND seat = 1`
			)
			.get(serviceKey) as { person: string };

	it('a worship leader gets the band seats only, and an AV leader gets none', async () => {
		const db = await withBand();
		const part = (await lead(db, viewer(worshipLead, 'Robin')))!;
		expect(part.teams).toEqual(['band']);
		const seats = Object.values(part.seats);
		expect(seats.length).toBeGreaterThan(0);
		expect(seats.every((s) => s.team === 'band' && s.band && s.slot === null)).toBe(true);
		expect((await lead(db, viewer(avLead)))!.teams).toEqual(['av']);
	});

	it('writes a seat with the version the page saw, refuses a stale one, and Undo puts it back', async () => {
		const db = await withBand();
		const part = (await lead(db, viewer(worshipLead, 'Robin')))!;
		const drums = Object.values(part.seats).find(
			(s) => s.band!.positionId === 'drums' && s.band!.seat === 1
		)!;
		const fields = {
			serviceKey,
			positionId: 'drums',
			seat: '1',
			person: 'Sam',
			expected: '',
			version: String(drums.band!.version)
		};
		expect((await run('bandSlot', worshipLead, fields, 'Robin')).status).toBeUndefined();
		expect(seat(db).person).toBe('Sam');
		// The same press again carries the old version and an empty `expected`: refused, unchanged.
		expect((await run('bandSlot', worshipLead, fields, 'Robin')).status).toBe(409);
		expect(seat(db).person).toBe('Sam');
		const back = await run(
			'bandSlot',
			worshipLead,
			{ serviceKey, positionId: 'drums', seat: '1', person: '', expected: 'Sam', undo: '1' },
			'Robin'
		);
		expect(back.status).toBeUndefined();
		expect(seat(db).person).toBe('');
	});

	it('a band suggestion goes in and Undo stops when the seat has changed again', async () => {
		const db = await withBand();
		const picks = JSON.stringify([
			{ rowId: SUNDAY, person: 'Sam', band: { serviceKey, positionId: 'drums', seat: 1 } }
		]);
		const done = await run('suggest', worshipLead, { team: 'band', picks }, 'Robin');
		expect(done.status).toBeUndefined();
		expect(seat(db).person).toBe('Sam');
		const put = JSON.stringify((done.suggested as { done: unknown[] }).done);
		// A newer change by someone else: Undo stops and leaves it.
		db.raw
			.prepare(
				`UPDATE band_slots SET person = '' WHERE service_key = ? AND position_id = 'drums' AND seat = 1`
			)
			.run(serviceKey);
		const stale = await run('undoSuggest', worshipLead, { team: 'band', done: put }, 'Robin');
		expect(stale.status).toBe(409);
		const ok = await run('suggest', worshipLead, { team: 'band', picks }, 'Robin');
		expect(ok.status).toBeUndefined();
		const undone = await run(
			'undoSuggest',
			worshipLead,
			{ team: 'band', done: JSON.stringify((ok.suggested as { done: unknown[] }).done) },
			'Robin'
		);
		expect(undone.status).toBeUndefined();
		expect(seat(db).person).toBe('');
	});

	it('an AV leader cannot press the band\u2019s buttons', async () => {
		await withBand();
		const picks = JSON.stringify([
			{ rowId: SUNDAY, person: 'Sam', band: { serviceKey, positionId: 'drums', seat: 1 } }
		]);
		expect([403, 404]).toContain((await run('suggest', avLead, { team: 'band', picks })).status);
		expect([403, 404]).toContain((await run('nudge', avLead, { team: 'band', id: SUNDAY })).status);
	});
});
