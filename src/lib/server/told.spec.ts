// What a leader reads after they change who serves (told.ts), held against what the hub really does
// next: the note in For you and the email the 5-minute pull sends. If one of those changes, this
// fails, so the sentence can never promise a message that does not go. Placeholder people, real
// migrations, a fake sender: nothing leaves this file.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { forYou } from './for-you';
import { setChoice } from './mail-optout';
import { seedRota } from './rota-seed.testutil';
import { callAction } from './sheet';
import { runSundayMail, type SundayMailEnv } from './sunday-mail';
import { refreshMirror } from './sync';
import { NOT_TOLD, bandWords, toldAfter, toldWords, type SeatChange } from './told';

const NOW = new Date('2026-11-24T15:00:00Z'); // Tuesday, 10 am at the church
const DAY = '2026-11-29';
const ENV = {
	MAIL_ROTA: 'on',
	MAIL_API_KEY: 'test-key-not-real',
	MAIL_FROM: 'Crestview Media <media@example.org>',
	LINK_SECRET: 'test-link-secret-not-real',
	PUBLIC_ORIGIN: 'https://hub.example.org'
} as SundayMailEnv;
const SOON = 'in about 15 minutes';
const BOTH_WAYS = `They are told in the hub now, and an email follows ${SOON}.`;
const HUB_ONLY =
	'They are told in the hub, and on their phone if they turned that on. No email goes out now.';

let db: ReturnType<typeof memoryD1>;
let fetcher: ReturnType<typeof vi.fn>;
const after = (minutes: number, from = NOW) => new Date(from.getTime() + minutes * 60_000);

/** They have used the hub: an account with a session, as a real sign-in leaves behind. */
function signIn(...people: string[]) {
	for (const p of people) {
		const email = `${p.toLowerCase()}@example.com`;
		db.raw
			.prepare(
				`INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 1, ?, ?)`
			)
			.run(`u-${p}`, p, email, '2026-11-01T00:00:00Z', '2026-11-01T00:00:00Z');
		db.raw
			.prepare(
				`INSERT INTO "session" (id, expiresAt, token, createdAt, updatedAt, userId) VALUES (?, ?, ?, ?, ?, ?)`
			)
			.run(`s-${p}`, '2027-05-01', `t-${p}`, '2026-11-01', '2026-11-20T15:00:00.000Z', `u-${p}`);
	}
}

const said = (
	team: string,
	changes: SeatChange[],
	o: { now?: Date; env?: SundayMailEnv; date?: string; me?: string[] } = {}
) =>
	toldAfter(
		db,
		o.env ?? ENV,
		{ team, date: o.date ?? DAY, changes, me: o.me ?? ['Pat'] },
		o.now ?? NOW
	);

/** A leader's write, as the page makes it, then the copy everybody reads. */
async function put(slot: string, value: string, now = NOW) {
	vi.setSystemTime(now);
	const r = await callAction(
		{ DB: db } as never,
		{
			action: 'setSlot',
			by: 'Pat',
			id: DAY,
			slot,
			value
		} as never
	);
	expect(r).toMatchObject({ ok: true });
	await refreshMirror({ DB: db }, { force: true, who: 'test' });
}

/** What reached this person: their notes, and the emails the pull sent them by `now`. */
async function reached(person: string, now = after(16), env = ENV) {
	vi.setSystemTime(now);
	await runSundayMail(db, env, now, { fetch: fetcher as unknown as typeof fetch });
	const list = await forYou(db, {
		rota: person,
		roles: ['volunteer', 'av:member', 'creative:member'] as AnyRole[],
		today: now.toISOString().slice(0, 10),
		now: now.toISOString()
	});
	const to = `${person.toLowerCase()}@example.com`;
	return {
		notes: list.items.filter((i) => i.kind === 'sunday').map((i) => i.title),
		mails: fetcher.mock.calls
			.map((c) => JSON.parse((c[1] as RequestInit).body as string) as { to: string[] })
			.filter((m) => m.to.includes(to)).length
	};
}

beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['Date'], now: NOW });
	db = memoryD1();
	fetcher = vi.fn(async () => new Response('{"id":"x"}'));
	await seedRota(db, structuredClone(fixture) as unknown as Snapshot);
	signIn('Jamie', 'Jordan', 'Taylor');
});
afterEach(() => {
	vi.useRealTimers();
});

describe('what it says is what happens', () => {
	it.each([
		['av', 'tradCamera', 'Jamie'],
		['creative', 'video', 'Taylor']
	])('put on a place of %s: a note now, an email a quiet quarter hour later', async (t, s, who) => {
		expect(await said(t, [{ person: who, on: true }])).toBe(BOTH_WAYS);
		await put(s, who);
		expect(await reached(who, after(5))).toMatchObject({ mails: 0 });
		const got = await reached(who);
		expect(got.mails).toBe(1);
		expect(got.notes).toHaveLength(1);
		expect(got.notes[0]).toMatch(/^Sun, Nov 29: you are now on /);
	});

	it('taken off a place: the same two ways', async () => {
		expect(await said('av', [{ person: 'Jordan', on: false }])).toBe(BOTH_WAYS);
		await put('tradSound', '');
		expect(await reached('Jordan')).toEqual({
			notes: ['Sun, Nov 29: you are off the rota'],
			mails: 1
		});
	});

	it('no email to somebody who takes none about changes, and no word on whose choice that is', async () => {
		await setChoice(db, 'Jamie', 'rota', 'off');
		expect(await said('av', [{ person: 'Jamie', on: true }])).toBe(HUB_ONLY);
		await put('tradCamera', 'Jamie');
		expect(await reached('Jamie')).toMatchObject({ mails: 0 });
	});

	it('none now for a weekly reader, and none while the hub has no sender', async () => {
		await setChoice(db, 'Jamie', 'rota', 'weekly');
		expect(await said('av', [{ person: 'Jamie', on: true }])).toBe(HUB_ONLY);
		await put('tradCamera', 'Jamie');
		expect(await reached('Jamie')).toMatchObject({ mails: 0 });
		for (const env of [
			{ ...ENV, MAIL_ROTA: 'off' },
			{ ...ENV, MAIL_API_KEY: '' }
		])
			expect(await said('av', [{ person: 'Jordan', on: false }], { env })).toBe(HUB_ONLY);
	});

	it('held overnight, it goes in the morning', async () => {
		const late = new Date('2026-11-25T01:50:00Z'); // 8:50 pm: a quarter of an hour on is quiet
		expect(await said('av', [{ person: 'Jamie', on: true }], { now: late })).toBe(
			'They are told in the hub now, and an email follows in the morning.'
		);
		await put('tradCamera', 'Jamie', late);
		expect(await reached('Jamie', after(20, late))).toMatchObject({ mails: 0 });
		expect(await reached('Jamie', new Date('2026-11-25T13:05:00Z'))).toMatchObject({ mails: 1 });
	});

	it('a note nobody can open is no message: only an email counts for somebody never signed in', async () => {
		expect(await said('av', [{ person: 'Sam', on: true }])).toBe(
			`An email to them goes out ${SOON}.`
		);
		await setChoice(db, 'Sam', 'rota', 'off');
		expect(await said('av', [{ person: 'Sam', on: true }])).toBe(NOT_TOLD);
	});

	it('put on and undone: nothing is sent, either way round', async () => {
		await put('tradCamera', 'Jamie');
		await put('tradCamera', '', after(0.2));
		expect(await reached('Jamie', after(20))).toMatchObject({ mails: 0 });
		await put('contSound', '');
		await put('contSound', 'Morgan', after(0.2));
		expect(await reached('Morgan', after(20))).toMatchObject({ mails: 0 });
		// Taken off for good after that is news.
		await put('contSound', '', after(30));
		expect(await reached('Morgan', after(50))).toMatchObject({ mails: 1 });
	});
});

describe('who it is about', () => {
	it('two people when one takes over from another', async () => {
		const both: SeatChange[] = [
			{ person: 'Jamie', on: true },
			{ person: 'Jordan', on: false }
		];
		expect(await said('av', both)).toBe(`Both are told in the hub now, and emails follow ${SOON}.`);
		expect(await said('av', [both[0], { person: 'Sam', on: false }])).toBe(
			'Both are told, in the hub or by email.'
		);
	});

	it('nothing about the leader themself, and nothing about a day that is over', async () => {
		expect(await said('av', [{ person: 'Pat', on: true }])).toBe('');
		expect(await said('av', [{ person: 'pat ', on: false }])).toBe('');
		expect(await said('av', [{ person: 'Jamie', on: true }], { date: '2026-11-22' })).toBe('');
		expect(await said('av', [])).toBe('');
	});

	it('a team added in the hub tells who is put on, never who is taken off', async () => {
		// Its own switch is off until a leader turns it on, so no email.
		expect(await said('xyz', [{ person: 'Jamie', on: true }])).toBe(HUB_ONLY);
		expect(await said('xyz', [{ person: 'Jamie', on: false }])).toBe(NOT_TOLD);
		expect(
			await said('xyz', [
				{ person: 'Jamie', on: true },
				{ person: 'Jordan', on: false }
			])
		).toBe('Jamie is told. Jordan is not, so tell Jordan yourself.');
	});

	it('the band hears nothing until the week of the service', async () => {
		const on = (person: string) => ({ person, on: true });
		expect(await said('band', [on('Jamie')])).toBe(
			'It is on their schedule now. No note goes out, so tell them yourself if it is soon.'
		);
		expect(bandWords([on('Jamie'), on('Jordan')])).toMatch(/^It is on their schedules now\./);
		expect(bandWords([on('Jamie'), { person: 'Jordan', on: false }])).toBe(NOT_TOLD);
	});
});

it('several people: who is told, and who the leader has to tell', () => {
	const who = (person: string, hub: boolean, mail: boolean) => ({ person, hub, mail });
	const all = ['Jamie', 'Jordan', 'Sam'];
	expect(
		toldWords(
			all.map((p) => who(p, true, true)),
			SOON
		)
	).toBe(`All 3 are told in the hub now, and emails follow ${SOON}.`);
	expect(
		toldWords(
			all.map((p) => who(p, true, false)),
			SOON
		)
	).toBe(
		'All 3 are told in the hub, and on their phones if they turned that on. No email goes out now.'
	);
	expect(
		toldWords(
			all.map((p) => who(p, false, true)),
			SOON
		)
	).toBe(`Emails to them go out ${SOON}.`);
	expect(
		toldWords(
			all.map((p) => who(p, false, false)),
			SOON
		)
	).toBe(NOT_TOLD);
	expect(
		toldWords(
			[who('Jamie', true, true), who('Jordan', false, false), who('Sam', false, false)],
			SOON
		)
	).toBe('Jamie is told. Jordan and Sam are not, so tell them yourself.');
	expect(toldWords([], SOON)).toBe('');
});
