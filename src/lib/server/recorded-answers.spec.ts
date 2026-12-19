// A leader writing down somebody else's answer (docs/REFERENCE.md "Recorded answers"), over the real
// migrations and through the service page's own action: who may, that it does what the person's own
// press does, that it says who wrote it down, that Undo puts back exactly what was there, that the
// person is never messaged, and that two special services on one date never mix. Placeholder names.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import fixture from '../../../fixtures/snapshot.json';
import { rolesOf, type AnyRole } from '#lib/capabilities.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { saveHubSettings } from './hub-settings';
import { seedRota } from './rota-seed.testutil';

const env = vi.hoisted(() => {
	const e: Record<string, unknown> = {
		DB: null,
		PUBLIC_ORIGIN: 'https://hub.example',
		BETTER_AUTH_SECRET: 'test-salt-not-real'
	};
	(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
		env: e
	};
	return e;
});
const { addDays, getService } = await import('./db');
const { confirm } = await import('./confirmations');
const { cantMakeIt } = await import('./team-actions');
const { backAfterAll, backForQueue } = await import('./back-after-all');
const { refreshMirror } = await import('./sync');
const { leadActionsWith } = await import('./service-page/lead-actions');
const { loadServicePage } = await import('./service-page/index');
const { dayHistory } = await import('./service-page/history');
const { loadYourPart } = await import('./service-page/your-part');
const { scheduleDesk } = await import('./schedule-desk');
const { forYou } = await import('./for-you');
const band = await import('./band-rota');
const member = await import('./band-member');
const choir = await import('./choir');
const { recordChoir } = await import('./recorded-answers');
const { callAction } = await import('./sheet');

const TODAY = '2026-11-30';
const SUNDAY = '2026-12-06';
const EVE = '2026-12-24';
const LATE = '2026-12-24#2';

const av = rolesOf('coordinator');
const ROLES = {
	av,
	creative: rolesOf('volunteer', [], ['creative:member', 'creative:lead']),
	worship: rolesOf('volunteer', [], ['worship:member', 'worship:lead']),
	both: [...av, 'worship:lead'] as AnyRole[],
	admin: rolesOf('admin'),
	volunteer: rolesOf('volunteer')
};
type Who = keyof typeof ROLES;

let db: ReturnType<typeof memoryD1>;
const mirror = () => refreshMirror({ DB: db } as never, { force: true, who: 'test' });
const deps = () => ({ env: env as never, db: db as unknown as D1Database, refresh: mirror });

/** Press the action as a leader; Jamie is on nothing in the fixture. */
async function record(
	as: Who,
	fields: Record<string, string>,
	rota = 'Jamie',
	today = TODAY
): Promise<{ status: number; message: string }> {
	const url = new URL(`https://hub.example/my/schedule/${SUNDAY}`);
	const locals = {
		roles: ROLES[as],
		role: 'volunteer',
		rota,
		user: { id: `u-${rota}`, name: rota }
	};
	try {
		const r = (await leadActionsWith(deps, () => today).record({
			locals,
			url,
			request: new Request(url, { method: 'POST', body: new URLSearchParams(fields) })
		} as never)) as { status?: number; message?: string; data?: { message: string } };
		return { status: r.status ?? 200, message: r.message ?? r.data?.message ?? '' };
	} catch (e) {
		if (isHttpError(e) || isRedirect(e)) return { status: e.status, message: '' };
		throw e;
	}
}
const all = (sql: string, ...args: string[]) =>
	db.raw.prepare(sql).all(...args) as Record<string, unknown>[];
const slotOf = async (id: string, k: string) =>
	((await getService(db, id))!.slots as Record<string, string>)[k];
/** Another leader changes a place, through the rota's own door. */
const put = async (id: string, slot: string, value: string) => {
	const r = await callAction(
		env as never,
		{
			action: 'setSlot',
			by: 'Pat',
			id,
			slot,
			value,
			expected: await slotOf(id, slot)
		} as never
	);
	expect(r.ok).toBe(true);
	await mirror();
};
const yesOf = (person: string, id: string) =>
	all(
		`SELECT slots, via, recorded_by FROM confirmations WHERE person = ? AND service_id = ?`,
		person,
		id
	)[0];
const notices = (person: string) =>
	all(`SELECT * FROM notifications WHERE person = ? AND kind = 'sunday'`, person);
const morgan = { id: SUNDAY, slot: 'tradSound', person: 'Morgan' };
const lead = async (as: Who, date = SUNDAY, rota = 'Jamie') =>
	(await loadServicePage(db, { roles: ROLES[as], rota, person: rota, acting: false }, date, TODAY))
		.lead;

let clock = 0;
/** The church clock moves on a second. */
const tick = () => vi.setSystemTime((clock += 1000));
afterEach(() => vi.useRealTimers());
beforeEach(async () => {
	clock = Date.parse(`${TODAY}T15:00:00Z`);
	vi.useFakeTimers({ toFake: ['Date'], now: clock });
	db = memoryD1();
	env.DB = db;
	for (const k of ['MAIL_ALERTS', 'MAIL_API_KEY', 'MAIL_FROM']) delete env[k];
	const s = structuredClone(fixture) as Snapshot;
	for (const rota of ['Bailey', 'Quinn'])
		s.people.push({ ...s.people[0], rota, full: `${rota} Example`, status: 'On rota' });
	await seedRota(db, s);
	await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, bandRota: true }, 'test', 'Pat');
});

describe('a yes on the rota', () => {
	it('counts like their own, says who wrote it down, and is in the History', async () => {
		expect(await record('av', { ...morgan, answer: 'yes' })).toMatchObject({ status: 200 });
		expect(yesOf('Morgan', SUNDAY)).toMatchObject({ slots: 'tradSound', recorded_by: 'Jamie' });
		const page = (await lead('av'))!;
		expect(page.seats[`${SUNDAY}|tradSound`].record?.by).toBe('Jamie');
		const desk = await scheduleDesk(db, av, TODAY, 'av', 'Jamie');
		expect(desk.states[SUNDAY]?.tradSound?.status).toBe('confirmed');
		expect(desk.records[`${SUNDAY}:tradSound`].record.by).toBe('Jamie');
		const h = await dayHistory(db, av, SUNDAY);
		expect(h.people!.map((l) => l.words)).toContainEqual(
			expect.stringMatching(/^Morgan said yes to .*Sound.*\(recorded by Jamie\)$/)
		);
		expect(notices('Morgan')).toEqual([]);
	});

	it('is told to the person, who can still answer for themselves', async () => {
		await record('av', { ...morgan, answer: 'yes' });
		const part = () =>
			loadYourPart(
				db,
				{ roles: ROLES.volunteer, rota: 'Morgan', person: 'Morgan', acting: false },
				{ date: SUNDAY, today: TODAY, rows: [], team: null }
			);
		expect((await part()).recorded).toEqual({ [SUNDAY]: 'Jamie' });
		await confirm(db, 'Morgan', SUNDAY, TODAY);
		expect((await part()).recorded).toEqual({});
		expect(yesOf('Morgan', SUNDAY).recorded_by).toBeNull();
		// A leader cannot take back what the person said.
		expect(await record('av', { ...morgan, answer: 'undo' })).toMatchObject({ status: 409 });
		expect(yesOf('Morgan', SUNDAY)).toBeTruthy();
	});

	it('Undo puts back the yes they had given before, as it was', async () => {
		// An older yes, to a job they no longer hold.
		db.raw
			.prepare(
				`INSERT INTO confirmations (person, service_id, slots, at, via)
				 VALUES ('Morgan', ?, 'tradStream', '2026-11-01T10:00:00Z', 'email')`
			)
			.run(SUNDAY);
		await record('av', { ...morgan, answer: 'yes' });
		expect(yesOf('Morgan', SUNDAY).slots).toBe('tradSound');
		expect((await record('av', { ...morgan, answer: 'undo' })).status).toBe(200);
		expect(yesOf('Morgan', SUNDAY)).toEqual({
			slots: 'tradStream',
			via: 'email',
			recorded_by: null
		});
		const h = await dayHistory(db, av, SUNDAY);
		expect(h.people![0].words).toMatch(/recorded answer for .*Sound.* was taken back by Jamie$/);
	});

	it('is refused for someone marked away, a moved place, a past day and your own place', async () => {
		db.raw.prepare(`INSERT INTO away (service_id, person) VALUES (?, 'Morgan')`).run(SUNDAY);
		expect((await record('av', { ...morgan, answer: 'yes' })).message).toMatch(/marked away/);
		expect((await record('av', { ...morgan, person: 'Lee', answer: 'yes' })).status).toBe(409);
		expect((await record('av', { ...morgan, answer: 'yes' }, 'Morgan')).message).toMatch(
			/your own/
		);
		expect((await record('av', { ...morgan, answer: 'yes' }, 'Jamie', '2026-12-07')).message).toBe(
			'That day is over.'
		);
		expect(all(`SELECT * FROM confirmations`)).toEqual([]);
	});
});

describe("a can't on the rota", () => {
	it('does what their own press does, and messages them nothing', async () => {
		expect((await record('av', { ...morgan, answer: 'no' })).status).toBe(200);
		expect(await slotOf(SUNDAY, 'tradSound')).toBe('');
		expect((await getService(db, SUNDAY))!.away).toContain('Morgan');
		expect(all(`SELECT slot, person, recorded_by FROM declines`)).toEqual([
			{ slot: 'tradSound', person: 'Morgan', recorded_by: 'Jamie' }
		]);
		expect(notices('Morgan')).toEqual([]);
		// Once somebody covers it, "You're covered" is only for those who pressed it themselves.
		await put(SUNDAY, 'tradSound', 'Casey');
		const mine = await forYou(db, {
			roles: ROLES.volunteer,
			rota: 'Morgan',
			person: 'Morgan',
			today: TODAY
		} as never).catch(() => []);
		expect(JSON.stringify(mine)).not.toMatch(/covered/i);
		expect(notices('Casey').length).toBe(1);
	});

	it('their own press is still news, as before', async () => {
		const d = { db: db as unknown as D1Database, sheet: env as never, refresh: mirror };
		await cantMakeIt(d, 'Morgan', SUNDAY, '', TODAY);
		expect(notices('Morgan').length).toBe(1);
	});

	it('Undo puts them back on every job, not away, with their own yes, and no message', async () => {
		await confirm(db, 'Morgan', SUNDAY, TODAY);
		const before = await getService(db, SUNDAY);
		await record('av', { ...morgan, answer: 'no' });
		const r = await record('av', { ...morgan, answer: 'undo' });
		expect(r).toEqual({ status: 200, message: 'Put back. Morgan is on it again.' });
		expect(await getService(db, SUNDAY)).toMatchObject({
			slots: before!.slots,
			away: before!.away
		});
		expect(yesOf('Morgan', SUNDAY)).toMatchObject({ slots: 'tradSound', recorded_by: null });
		expect(notices('Morgan')).toEqual([]);
		// The leaders are not told that the person came back by themselves.
		expect(await backForQueue(db, TODAY)).toEqual([]);
		// Nobody is left under "said no" for a thing they never said.
		expect((await lead('av'))!.seats[`${SUNDAY}|tradSound`].saidNo).toBe('');
	});

	it('Undo is refused once someone else is on it, and leaves their own days away alone', async () => {
		await record('av', { ...morgan, answer: 'no' });
		await put(SUNDAY, 'tradSound', 'Casey');
		expect((await record('av', { ...morgan, answer: 'undo' })).message).toMatch(/changed since/);
		expect(await slotOf(SUNDAY, 'tradSound')).toBe('Casey');
	});

	it('the person can still come back by themselves, and then it is their own', async () => {
		await record('av', { ...morgan, answer: 'no' });
		const d = { db: db as unknown as D1Database, sheet: env as never, refresh: mirror };
		expect((await backAfterAll(d, 'Morgan', SUNDAY, TODAY)).ok).toBe(true);
		expect(await slotOf(SUNDAY, 'tradSound')).toBe('Morgan');
		expect((await backForQueue(db, TODAY)).map((r) => r.person)).toEqual(['Morgan']);
		expect((await record('av', { ...morgan, answer: 'undo' })).status).toBe(409);
	});

	it('says before the press who is told, with the emails that are on', async () => {
		const told = async () => (await lead('av'))!.seats[`${SUNDAY}|tradSound`].record!.told;
		expect(await told()).toBe('The AV leaders see it in the hub and on their phones.');
		Object.assign(env, {
			MAIL_ALERTS: 'on',
			MAIL_API_KEY: 'test-key-not-real',
			MAIL_FROM: 'Crestview Media <media@example.org>'
		});
		expect(await told()).toContain('The AV leaders also get an email.');
	});
});

describe('who may', () => {
	it("only a leader of that team's people", async () => {
		for (const as of ['volunteer', 'worship', 'creative'] as const) {
			expect((await record(as, { ...morgan, answer: 'yes' })).status, as).toBeGreaterThanOrEqual(
				400
			);
			expect((await record(as, { ...morgan, answer: 'no' })).status, as).toBeGreaterThanOrEqual(
				400
			);
		}
		const taylor = { id: SUNDAY, slot: 'video', person: 'Taylor' };
		expect((await record('creative', { ...taylor, answer: 'yes' })).status).toBe(200);
		expect(await slotOf(SUNDAY, 'tradSound')).toBe('Morgan');
		expect(all(`SELECT person FROM confirmations`)).toEqual([{ person: 'Taylor' }]);
	});

	it('not when one answer would also speak for another team', async () => {
		await put(SUNDAY, 'photo', 'Morgan');
		const r = await record('creative', {
			id: SUNDAY,
			slot: 'photo',
			person: 'Morgan',
			answer: 'no'
		});
		expect(r.status).toBe(409);
		expect(r.message).toMatch(/Morgan also has Sound that day/);
		expect(await slotOf(SUNDAY, 'tradSound')).toBe('Morgan');
	});

	it('the Schedule desk offers it to leaders of that desk only', async () => {
		const d = await scheduleDesk(db, ['pastor'] as AnyRole[], TODAY, 'av');
		expect(d.records).toEqual({});
		const c = await scheduleDesk(db, ROLES.creative, TODAY, 'creative');
		expect(Object.keys(c.records).every((k) => /:(photo|video)$/.test(k))).toBe(true);
	});

	it("History keeps another team's recorded answers back", async () => {
		await record('av', { ...morgan, answer: 'yes' });
		for (const as of ['creative', 'worship'] as const)
			expect(JSON.stringify((await dayHistory(db, ROLES[as], SUNDAY)).people)).not.toContain(
				'Morgan'
			);
	});
});

describe('two special services on one date', () => {
	it('only touch the service the leader pressed', async () => {
		await record('av', { id: LATE, slot: 'tradStream', person: 'Jordan', answer: 'no' });
		expect(await slotOf(LATE, 'tradStream')).toBe('');
		expect(await slotOf(EVE, 'tradSound')).toBe('Pat');
		expect((await getService(db, EVE))!.away).toEqual([]);
		await record('av', { id: EVE, slot: 'tradSound', person: 'Pat', answer: 'yes' });
		const seats = (await lead('av', EVE))!.seats;
		expect(seats[`${EVE}|tradSound`].record?.by).toBe('Jamie');
		expect(seats[`${LATE}|tradStream`].saidNo).toBe('Jordan');
		expect(
			await record('av', { id: LATE, slot: 'tradStream', person: 'Jordan', answer: 'undo' })
		).toEqual({ status: 200, message: 'Put back. Jordan is on it again.' });
		expect(await slotOf(LATE, 'tradStream')).toBe('Jordan');
		expect(yesOf('Pat', EVE).recorded_by).toBe('Jamie');
		const words = (await dayHistory(db, av, EVE)).people!.map((l) => l.words);
		expect(words.some((w) => /^Christmas Eve, late service.*Jordan can't make/.test(w))).toBe(true);
	});
});

describe('the band', () => {
	let KEY = '';
	const seat = () => ({ serviceKey: KEY, positionId: 'keys', seat: '1', person: 'Bailey' });
	const live = () => member.liveBandAnswer(db, 'Bailey', KEY);
	beforeEach(async () => {
		for (const rota of ['Bailey', 'Quinn'])
			await band.setBandMember(db, { rota, on: true, expected: false, by: 'Pat' });
		await band.ensureBandServices(db, TODAY, addDays(TODAY, 40), 'Pat');
		const s = (await band.listBandServices(db, SUNDAY, SUNDAY)).find((x) => x.needed)!;
		KEY = s.key;
		await band.setBandSlot(db, { ...seat(), seat: 1, expected: '', by: 'Pat' });
	});

	it('only a worship leader, and the place stays theirs', async () => {
		expect((await record('av', { ...seat(), answer: 'no' })).status).toBeGreaterThanOrEqual(400);
		expect((await record('worship', { ...seat(), answer: 'no' })).status).toBe(200);
		expect((await live()).cant?.by).toBe('Jamie');
		expect((await member.seatHeld(db, { ...seat(), seat: 1 }))?.person).toBe('Bailey');
		const s = Object.values((await lead('worship'))!.seats).find((x) => x.band && x.saidNo)!;
		expect(s.record).toMatchObject({ by: 'Jamie' });
		expect(s.record!.told).toBe('The worship leaders see it in the hub and on their phones.');
		// Nobody is asked to cover by a leader's recording.
		expect(
			await member.coverWishes(db, { today: TODAY, after: '2000-01-01', before: '2100-01-01' })
		).toEqual([]);
	});

	it("Undo brings back the yes or the can't they had given, with its reason", async () => {
		await member.setBandConfirm(db, { rota: 'Bailey', serviceKey: KEY, on: true });
		tick();
		await record('worship', { ...seat(), answer: 'no' });
		tick();
		expect((await record('worship', { ...seat(), answer: 'undo' })).status).toBe(200);
		expect(await live()).toMatchObject({ yes: { by: null }, cant: null });
		await member.setBandDecline(db, {
			rota: 'Bailey',
			serviceKey: KEY,
			on: true,
			reason: 'At a wedding'
		});
		tick();
		await record('worship', { ...seat(), answer: 'yes' });
		expect(await live()).toMatchObject({ yes: { by: 'Jamie' }, cant: null });
		tick();
		await record('worship', { ...seat(), answer: 'undo' });
		expect(await live()).toMatchObject({ yes: null, cant: { by: null } });
		const notes = await member.seatNotes(db, await band.listBandServices(db, SUNDAY, SUNDAY));
		expect(Object.values(notes)).toEqual([{ reason: 'At a wedding' }]);
		// What they said themselves is not a leader's to take back.
		expect((await record('worship', { ...seat(), answer: 'undo' })).status).toBe(409);
	});

	it('their own answer takes over, and History names it for worship leaders only', async () => {
		await record('worship', { ...seat(), answer: 'yes' });
		await member.setBandDecline(db, { rota: 'Bailey', serviceKey: KEY, on: true });
		expect((await live()).cant?.by).toBeNull();
		const words = async (as: Who) =>
			JSON.stringify((await dayHistory(db, ROLES[as], SUNDAY)).people);
		expect(await words('worship')).toMatch(/Bailey said yes to [^"]*Keys \(recorded by Jamie\)/);
		expect(await words('av')).not.toContain('Bailey');
	});

	it('a reason is for worship leaders: not the AV leaders, the team or the History', async () => {
		await member.setBandDecline(db, {
			rota: 'Bailey',
			serviceKey: KEY,
			on: true,
			reason: 'Secret wedding',
			suggested: 'Quinn'
		});
		// The leaders' part is streamed, so it is waited for before it is read.
		const page = async (as: Who) => {
			const p = await loadServicePage(
				db,
				{ roles: ROLES[as], rota: 'Jamie', person: 'Jamie', acting: false },
				SUNDAY,
				TODAY
			);
			return JSON.stringify([p, await p.lead]);
		};
		expect(await page('worship')).toContain('Secret wedding');
		for (const as of ['av', 'creative', 'volunteer'] as const)
			expect(await page(as), as).not.toContain('Secret wedding');
		expect(JSON.stringify(await dayHistory(db, ROLES.admin, SUNDAY))).not.toContain('Secret');
		expect(JSON.stringify(all(`SELECT * FROM audit`))).not.toContain('Secret');
	});
});

describe('the choir', () => {
	const SALT = 'test-salt-not-real';
	const ask = (answer: 'yes' | 'no' | 'undo', by = 'Jamie', today = TODAY) =>
		recordChoir(db, { date: SUNDAY, person: 'Bailey', answer, by }, today);
	const row = async () =>
		(await choir.choirSundays(db, [SUNDAY], SALT))[0].people.find((p) =>
			p.label.startsWith('Bail')
		);
	beforeEach(() => choir.putOnChoir(db, { person: 'Bailey', salt: SALT, by: 'Pat' }));

	it('is recorded, shown, and gone again with Undo', async () => {
		expect((await ask('yes')).ok).toBe(true);
		expect(await row()).toMatchObject({ answer: 'yes', recordedBy: 'Jamie' });
		expect(JSON.stringify((await dayHistory(db, ROLES.worship, SUNDAY)).people)).toContain(
			'Bailey said yes to the choir (recorded by Jamie)'
		);
		expect((await ask('undo')).ok).toBe(true);
		expect(await row()).toMatchObject({ answer: '' });
		expect((await ask('undo')).ok).toBe(false);
	});

	it("gives back their own can't, its reason and who they thought of", async () => {
		await choir.setChoirSunday(db, {
			person: 'Bailey',
			date: SUNDAY,
			answer: 'no',
			reason: 'Travelling',
			suggested: 'Quinn'
		});
		const own = all(`SELECT * FROM choir_sundays`);
		await ask('yes');
		expect(await row()).not.toHaveProperty('reason');
		await ask('undo');
		expect(all(`SELECT * FROM choir_sundays`)).toEqual(own);
	});

	it('is theirs again once they answer, and never yours or a past one', async () => {
		await ask('no');
		await choir.setChoirSunday(db, { person: 'Bailey', date: SUNDAY, answer: 'yes' });
		expect(await row()).toMatchObject({ answer: 'yes' });
		expect(await row()).not.toHaveProperty('recordedBy');
		expect((await ask('undo')).ok).toBe(false);
		expect((await ask('no', 'Bailey')).ok).toBe(false);
		expect((await ask('no', 'Jamie', '2026-12-07')).ok).toBe(false);
	});
});
