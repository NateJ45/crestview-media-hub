// Being put on a date in a team added in the hub: what For you, a phone and the two emails say, to
// whom, and when nothing goes. Made-up team `xyz`, placeholder people, a fake sender only.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import { setCatalog } from '#lib/catalog.js';
import { EMAIL_CONTROLS } from '#lib/email-controls.js';
import { messageFor, pushable } from '#lib/push-rules.js';
import type { Action, Snapshot } from '#lib/rota-types.js';
import { setTeamFeatures } from '#lib/team-features.js';
import { setTeamNames } from '#lib/team-names.js';
import { hubCatalogAction, loadCatalog } from './catalog';
import { memoryD1 } from './d1-sqlite.testutil';
import { readControls, saveControl } from './email-controls';
import { forYou, markRead } from './for-you';
import { setStopped } from './mail-optout';
import { seedRota } from './rota-seed.testutil';
import { callAction } from './sheet';
import { refreshMirror } from './sync';
import { addTeamMember } from './team-members';
import { cantPart, confirmPart, partId } from './team-part';
import { runTeamPlaceMail, type TeamPlaceEnv } from './team-place-mail';
import { loadTeamFeatures, loadTeamNames } from './teams-db';
import { createTeam, retireTeam } from './teams-manage';

const NOW = new Date('2026-12-15T15:00:00Z'); // Tuesday, 10 am at the church
const TODAY = '2026-12-15';
const SOON = '2026-12-20';
const LATER = '2026-12-27';
const ENV = {
	MAIL_ROTA: 'on',
	MAIL_API_KEY: 'test-key-not-real',
	MAIL_FROM: 'Crestview Media <media@example.org>',
	LINK_SECRET: 'test-link-secret-not-real',
	PUBLIC_ORIGIN: 'https://hub.example.org'
} as TeamPlaceEnv;

let db: ReturnType<typeof memoryD1>;
let door: string;
let fetcher: ReturnType<typeof vi.fn>;
type Sent = { to: string[]; subject: string; text: string; reply_to?: string | string[] };
const sent = () =>
	fetcher.mock.calls.map((c) => JSON.parse((c[1] as RequestInit).body as string)) as Sent[];
const at = (iso: string) => new Date(iso);
const run = (now: Date, env = ENV) => {
	vi.setSystemTime(now);
	return runTeamPlaceMail(db, env, now, { fetch: fetcher as unknown as typeof fetch });
};
const switchIt = (enabled: boolean) =>
	saveControl(db, 'team-place', { enabled, day: 0, hour: 9 }, NOW);
const mirror = () => refreshMirror({ DB: db }, { force: true, who: 'test' });
/** A place filled the way its leader's page fills it. */
async function put(id: string, person: string, o: { seat?: number; by?: string; now?: Date } = {}) {
	vi.setSystemTime(o.now ?? NOW);
	const slot = `trad:${door}:${o.seat ?? 1}`;
	const act = (a: object) =>
		callAction({ DB: db } as never, { by: o.by ?? 'Pat', ...a } as unknown as Action);
	await act({ action: 'addSeat', id, part: 'trad', job: door });
	expect(await act({ action: 'setSlot', id, slot, value: person })).toMatchObject({ ok: true });
	await mirror();
	return slot;
}
const lines = async (rota: string, now = NOW) => {
	const list = await forYou(db, {
		rota,
		roles: ['volunteer', 'av:member', 'xyz:member'] as AnyRole[],
		today: now.toISOString().slice(0, 10),
		now: now.toISOString()
	});
	return list.items.filter((i) => i.key.startsWith('place:'));
};

beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['Date'], now: NOW });
	fetcher = vi.fn(async () => new Response('{"id":"x"}'));
	db = memoryD1();
	const snap = structuredClone(fixture) as unknown as Snapshot;
	for (const rota of ['Quinn', 'Avery'])
		snap.people.push({
			...structuredClone(snap.people[0]),
			rota,
			full: `${rota} Example`,
			email: `${rota.toLowerCase()}@example.com`,
			guardian: ''
		});
	await seedRota(db, snap);
	await createTeam(db, 'Pat', ['admin'], { key: 'xyz', name: 'Welcome' });
	await loadTeamNames(db);
	await loadTeamFeatures(db);
	const team = 'xyz';
	await addTeamMember(db, { subject: 'Quinn', kind: 'rota', team, level: 'member' }, 'Pat');
	await addTeamMember(db, { subject: 'Avery', kind: 'rota', team, level: 'lead' }, 'Pat');
	const job = { team, name: 'Door', hue: 'cam', icon: 'mic', arriveMinutes: 15 };
	await hubCatalogAction(db, { action: 'addJob', by: 'Pat', ...job } as Action);
	door = (await loadCatalog(db)).jobs.find((j) => j.name === 'Door')!.key;
	for (const name of ['Quinn', 'Avery'])
		db.raw
			.prepare(
				`INSERT INTO job_marks (job, name, value, changed_at, changed_by) VALUES (?, ?, 'Trained', ?, 'Pat')`
			)
			.run(door, `${name} Example`, NOW.toISOString());
	await mirror();
});
afterEach(() => {
	vi.useRealTimers();
	setCatalog(null);
	setTeamNames(null);
	setTeamFeatures(null);
});

describe('For you and a phone', () => {
	it('says they were put on a later date, to them and nobody else', async () => {
		await put(LATER, 'Quinn');
		const [line, ...rest] = await lines('Quinn');
		expect(rest).toEqual([]);
		expect(line).toMatchObject({
			kind: 'sunday',
			title: 'You are on Sun, Dec 27',
			unread: true,
			priority: 'heads',
			action: { type: 'confirm', serviceId: partId(LATER) }
		});
		expect(line.detail).toContain('Door');
		expect(pushable(line)).toBe(true);
		expect(messageFor([line], 1)).toMatchObject({ title: line.title, body: line.detail });
		for (const other of ['Sam', 'Avery', 'Pat']) expect(await lines(other), other).toEqual([]);
	});

	it('asks in the week before, and stops once they say yes or no, or are taken off', async () => {
		await put(LATER, 'Quinn');
		const week = at('2026-12-20T15:00:00Z');
		const [ask] = await lines('Quinn', week);
		expect(ask).toMatchObject({ kind: 'confirm', title: 'Will you be there Sun, Dec 27?' });
		expect(ask).toMatchObject({ priority: 'answer', unread: true });
		expect(pushable(ask)).toBe(true);
		expect(messageFor([ask], 1).body).toContain("You're on Door");
		// Opened: still waiting, and not sent to a phone again.
		await markRead(db, 'Quinn', [ask.key]);
		expect(pushable((await lines('Quinn', week))[0])).toBe(false);
		await confirmPart(db, 'Quinn', partId(LATER), '2026-12-20');
		expect(await lines('Quinn', week)).toEqual([]);

		// One more place on that date is a new question.
		await put(LATER, 'Quinn', { seat: 2 });
		const [again] = await lines('Quinn', week);
		expect(again.key).not.toBe(ask.key);
		expect(again.unread).toBe(true);
		const deps = { sheet: { DB: db }, db, refresh: mirror } as never;
		expect(await cantPart(deps, 'Quinn', partId(LATER), '2026-12-20')).toMatchObject({ ok: true });
		expect(await lines('Quinn', week)).toEqual([]);

		const slot = await put(SOON, 'Quinn');
		expect(await lines('Quinn')).toHaveLength(1);
		const off = { action: 'setSlot', by: 'Pat', id: SOON, slot, value: '' };
		await callAction({ DB: db } as never, off as Action);
		await mirror();
		expect(await lines('Quinn')).toEqual([]);
	});

	it('is quiet about a place they gave themself, an old one, and a retired team', async () => {
		await put(LATER, 'Avery', { by: 'Avery' });
		expect(await lines('Avery')).toEqual([]);
		await put(LATER, 'Quinn', { seat: 2 });
		db.raw
			.prepare(
				`UPDATE assignments SET changed_at = '2026-10-01T10:00:00.000Z' WHERE person = 'Quinn'`
			)
			.run();
		expect(await lines('Quinn')).toEqual([]);
		await put(SOON, 'Quinn');
		expect(await lines('Quinn')).toHaveLength(1);
		await retireTeam(db, 'Pat', ['admin'], 'xyz');
		await loadTeamNames(db);
		expect(await lines('Quinn')).toEqual([]);
	});
});

describe('the emails', () => {
	const SETTLED = at('2026-12-15T15:20:00Z');

	it('are off until a leader switches them on, and need MAIL_ROTA too', async () => {
		expect(EMAIL_CONTROLS['team-place']).toMatchObject({ offUntilSet: true, toggle: true });
		expect((await readControls(db))['team-place'].enabled).toBe(false);
		await put(LATER, 'Quinn');
		expect(await run(SETTLED)).toBe(0);
		await switchIt(true);
		expect(await run(SETTLED, { ...ENV, MAIL_ROTA: 'yes' })).toBe(0);
		expect(fetcher).not.toHaveBeenCalled();
		expect(db.raw.prepare(`SELECT COUNT(*) AS n FROM member_mail`).get()).toEqual({ n: 0 });
		expect(await run(SETTLED)).toBe(1);
		await switchIt(false);
		await put(LATER, 'Avery', { seat: 2 });
		expect(await run(SETTLED)).toBe(0);
	});

	it('say it once, after 15 minutes, to that person only, with replies to the team’s leaders', async () => {
		await switchIt(true);
		await put(LATER, 'Quinn');
		await put(LATER, 'Avery', { seat: 2, by: 'Avery' });
		expect(await run(at('2026-12-15T15:10:00Z'))).toBe(0);
		expect(await run(SETTLED)).toBe(1);
		expect(await run(SETTLED)).toBe(0);
		const [m] = sent();
		expect(m.to).toEqual(['quinn@example.com']);
		expect(m.subject).toContain('December 27');
		expect(m.text).toContain('Door');
		expect(m.text).toContain('/my/settings#email');
		expect(m.text).not.toMatch(/Avery|Pat|Sam/);
		expect([m.reply_to].flat()).toEqual(['avery@example.com']);
	});

	it('do not replay old changes, and go once more when they are put back on', async () => {
		await switchIt(true);
		await put(LATER, 'Quinn', { now: at('2026-12-13T15:00:00Z') });
		expect(await run(SETTLED)).toBe(0);
		await put(LATER, '');
		await put(LATER, 'Quinn');
		expect(await run(SETTLED)).toBe(1);
	});

	it('remind two days before, whether or not they have answered, and only once', async () => {
		await put(SOON, 'Quinn', { now: at('2026-12-10T15:00:00Z') });
		await put(SOON, 'Avery', { seat: 2, now: at('2026-12-10T15:00:00Z') });
		await switchIt(true);
		await confirmPart(db, 'Quinn', partId(SOON), TODAY);
		expect(await run(at('2026-12-17T15:00:00Z'))).toBe(0);
		const friday = at('2026-12-18T15:00:00Z');
		expect(await run(friday)).toBe(2);
		expect(await run(friday)).toBe(0);
		expect(await run(at('2026-12-19T15:00:00Z'))).toBe(0);
		const by = Object.fromEntries(sent().map((m) => [m.to[0], m.text]));
		expect(by['quinn@example.com']).not.toContain('Please say if you can be there');
		expect(by['avery@example.com']).toContain('Please say if you can be there');
	});

	it('put on two days before: the reminder says it, not two emails', async () => {
		await switchIt(true);
		await put(SOON, 'Quinn', { now: at('2026-12-18T15:00:00Z') });
		expect(await run(at('2026-12-18T15:05:00Z'))).toBe(0);
		expect(await run(at('2026-12-18T15:20:00Z'))).toBe(1);
		expect(await run(at('2026-12-19T14:30:00Z'))).toBe(0);
		expect(sent()[0].subject).toContain('Reminder');
	});

	it('keep a person’s own choices, quiet hours, and say nothing once they are off the date', async () => {
		await switchIt(true);
		const slot = await put(LATER, 'Quinn');
		expect(await run(at('2026-12-16T03:00:00Z'))).toBe(0);
		await setStopped(db, 'Quinn', 'rota', true);
		expect(await run(SETTLED)).toBe(0);
		await setStopped(db, 'Quinn', 'rota', false);
		const off = { action: 'setSlot', by: 'Pat', id: LATER, slot, value: '' };
		await callAction({ DB: db } as never, off as Action);
		await mirror();
		expect(await run(SETTLED)).toBe(0);
		await put(SOON, 'Quinn', { now: at('2026-12-10T15:00:00Z') });
		await setStopped(db, 'Quinn', 'sunday', true);
		expect(await run(at('2026-12-18T15:00:00Z'))).toBe(0);
		expect(fetcher).not.toHaveBeenCalled();
	});

	it('in test mode go to the test address only, and leave the real one still to send', async () => {
		await switchIt(true);
		await put(LATER, 'Quinn');
		const test = { ...ENV, MAIL_TEST_TO: 'tester@example.org' } as TeamPlaceEnv;
		expect(await run(SETTLED, test)).toBe(1);
		expect(sent().map((m) => m.to)).toEqual([['tester@example.org']]);
		expect(await run(SETTLED)).toBe(1);
		expect(sent().at(-1)!.to).toEqual(['quinn@example.com']);
	});

	it('a retired team emails nobody', async () => {
		await switchIt(true);
		await put(LATER, 'Quinn');
		await retireTeam(db, 'Pat', ['admin'], 'xyz');
		await loadTeamNames(db);
		expect(await run(SETTLED)).toBe(0);
	});
});
