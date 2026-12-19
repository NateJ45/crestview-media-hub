// Band and choir "I can't" with someone who could do it instead (docs/REFERENCE.md "Band and choir:
// I can't"), over the real migrations and through the one sender: who may be picked, that one email
// goes to that person once, that it says who suggested them and never why, every way it must not go, and
// what a yes, a no, an Undo and an old link do (suggested-asks.ts; AV in suggested-asks.spec.ts). Fake fetch
// only; placeholder names and example.org.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { saveHubSettings } from './hub-settings';
import { seedRota } from './rota-seed.testutil';

const env = vi.hoisted(() => {
	const e: Record<string, unknown> = { DB: null, BETTER_AUTH_SECRET: 'test-salt-not-real' };
	(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
		env: e
	};
	return e;
});
const band = await import('./band-rota');
const { leaderInbox, seatNotes, setBandConfirm, setBandDecline } = await import('./band-member');
const { answerWorshipAsk, askView, findAsk } = await import('./suggested-asks');
const { runBandMail } = await import('./band-mail');
const { runChoirMail } = await import('./choir-mail');
const { choirAnswer, choirSundays, putOnChoir, setChoirSunday } = await import('./choir');
const { askedBefore, coverAsksOn, coverChoices, pickNote, pickedCover } =
	await import('./worship-cover');
const { addAway } = await import('./away-store');
const { teamOfTag } = await import('./reply-to');
const { setChoice } = await import('./mail-optout');
const { saveControl } = await import('./email-controls');
type MailEnv = import('./band-mail').BandMailEnv;

const MAIL = {
	BAND_EMAILS: 'on',
	MAIL_API_KEY: 'test-key-not-real',
	MAIL_FROM: 'Crestview Media <media@example.org>',
	LINK_SECRET: 'test-link-secret-not-real',
	PUBLIC_ORIGIN: 'https://hub.example.org',
	ADMIN_EMAILS: ''
} as MailEnv;
const SALT = 'test-salt-not-real';
const SUNDAY = '2026-12-13';
/** A Tuesday, 10 am at the church: no weekly email is due. */
const PRESSED = new Date('2026-12-01T15:00:00Z');
const later = (minutes: number) => new Date(PRESSED.getTime() + minutes * 60_000);

let db: ReturnType<typeof memoryD1>;
let fetcher: ReturnType<typeof vi.fn>;
let KEY = '';
const sent = () =>
	(
		fetcher.mock.calls.map((c) => JSON.parse((c[1] as RequestInit).body as string)) as {
			to: string[];
			subject: string;
			text: string;
			html?: string;
		}[]
	).filter((m) => /Can you (do|sing)/.test(m.subject));
const deps = () => ({ fetch: fetcher as unknown as typeof fetch });
const run = (now = later(10), e: MailEnv = MAIL) => runBandMail(db, e, now, deps());
const runChoir = (now = later(10), e: MailEnv = MAIL) => runChoirMail(db, e, now, deps());
const ask = () => ({ kind: 'band' as const, serviceKey: KEY });
const cant = (over: Partial<Parameters<typeof setBandDecline>[1]> = {}) =>
	setBandDecline(db, {
		rota: 'Bailey',
		serviceKey: KEY,
		on: true,
		now: PRESSED,
		reason: 'Secret wedding',
		suggested: 'Quinn',
		told: true,
		...over
	});
const asks = () =>
	db.raw.prepare(`SELECT * FROM worship_asks ORDER BY asked_at`).all() as {
		id: string;
		kind: string;
		status: string;
		asked: string;
	}[];
const seated = async () =>
	(await band.listBandServices(db, SUNDAY, SUNDAY))
		.find((v) => v.key === KEY)!
		.seats.find((x) => x.positionId === 'keys' && x.seat === 1)!.person;

beforeEach(async () => {
	db = memoryD1();
	env.DB = db;
	for (const k of Object.keys(MAIL)) delete env[k];
	fetcher = vi.fn(async () => new Response('{"id":"x"}'));
	const s = structuredClone(fixture) as Snapshot;
	for (const rota of ['Bailey', 'Quinn', 'Rowan', 'Avery'])
		s.people.push({
			...s.people[0],
			rota,
			full: `${rota} Example`,
			status: 'On rota',
			email: `${rota.toLowerCase()}@example.org`
		});
	await seedRota(db, s);
	await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, bandRota: true }, 'test', 'Pat');
	for (const [rota, level] of [
		['Bailey', 'plays'],
		['Quinn', 'plays'],
		['Rowan', 'learning'],
		['Avery', null]
	] as const) {
		await band.setBandMember(db, { rota, on: true, expected: false, by: 'Pat' });
		if (level)
			await band.setBandSkill(db, { rota, positionId: 'keys', level, expected: null, by: 'Pat' });
	}
	await band.ensureBandServices(db, '2026-12-01', '2027-01-10', 'Pat');
	KEY = (await band.listBandServices(db, SUNDAY, SUNDAY)).find((v) => v.needed)!.key;
	await band.setBandSlot(db, {
		serviceKey: KEY,
		positionId: 'keys',
		seat: 1,
		person: 'Bailey',
		expected: '',
		by: 'Pat'
	});
});

describe('who can be picked', () => {
	it('only someone who plays it, is not away and is not on already; first names, no real keys', async () => {
		const c = await coverChoices(db, 'Bailey', ask());
		expect(c.people.map((p) => p.label)).toEqual(['Quinn']);
		expect(c.people[0].key).not.toContain('Quinn');
		expect(await pickedCover(db, 'Bailey', ask(), c.people[0].key)).toMatchObject({
			person: 'Quinn'
		});
		expect(await pickedCover(db, 'Bailey', ask(), 'Quinn')).toBe('gone');
		expect(await pickedCover(db, 'Bailey', ask(), '')).toBeNull();
		// Nobody else may ask who could take this place.
		expect((await coverChoices(db, 'Avery', ask())).people).toEqual([]);
	});

	it('says whether anyone is really emailed', async () => {
		expect(await coverAsksOn(db, 'band', MAIL)).toBe(true);
		expect(await coverAsksOn(db, 'band', { ...MAIL, BAND_EMAILS: undefined })).toBe(false);
		expect(await coverAsksOn(db, 'band', { ...MAIL, MAIL_API_KEY: undefined })).toBe(false);
		expect((await coverChoices(db, 'Bailey', ask())).asks).toBe(false);
	});
});

describe('the band email', () => {
	it('goes once to the person picked, says who suggested them, and never says why', async () => {
		await cant();
		await run();
		const [m, ...rest] = sent();
		expect(rest).toEqual([]);
		expect(m.to).toEqual(['quinn@example.org']);
		expect(m.subject).toMatch(/^Can you do .*Keys on December 13\?$/);
		expect(JSON.stringify(m)).not.toMatch(/Secret|wedding/);
		for (const w of ['Suggested by', 'Bailey', 'Keys', 'Contemporary', 'Time', '/go/ask/'])
			expect(m.text).toContain(w);
		expect(m.text).toContain('/go/stop/');
		// "Reply to this email and the worship leaders will see it": replies do go to them.
		expect([teamOfTag('band-cover'), teamOfTag('choir-cover')]).toEqual(['worship', 'worship']);
		await run(later(20));
		// Saying it again, or after a change of mind, asks nobody twice.
		await cant({ on: false, now: later(21) });
		await cant({ now: later(22) });
		await run(later(40));
		expect(sent()).toHaveLength(1);
		// They are asked, not put on.
		const seats = (await band.listBandServices(db, SUNDAY, SUNDAY)).flatMap((v) => v.seats);
		expect(JSON.stringify(seats)).not.toContain('Quinn');
	});

	it('waits a few minutes, so an Undo asks nobody, and is never a backlog', async () => {
		await cant();
		await run(later(2));
		expect(sent()).toEqual([]);
		await cant({ on: false, now: later(3) });
		await run(later(10));
		expect(sent()).toEqual([]);
		await cant({ now: later(11) });
		await run(later(60 * 72));
		expect(sent()).toEqual([]);
	});

	it.each([
		['the person has band emails off', () => setChoice(db, 'Quinn', 'band', 'off')],
		[
			'they are away by then',
			() =>
				addAway(db, {
					person: 'Quinn',
					kind: 'date',
					from: SUNDAY,
					to: SUNDAY,
					by: 'Quinn',
					source: 'self'
				} as never)
		],
		[
			'they no longer play it',
			() =>
				band.setBandSkill(db, {
					rota: 'Quinn',
					positionId: 'keys',
					level: null,
					expected: 'plays',
					by: 'Pat'
				})
		],
		[
			'a leader has filled the place',
			() =>
				band.setBandSlot(db, {
					serviceKey: KEY,
					positionId: 'keys',
					seat: 1,
					person: 'Quinn',
					expected: 'Bailey',
					by: 'Pat'
				})
		]
	])('does not go when %s', async (_, change) => {
		await cant();
		await change();
		await run();
		expect(sent()).toEqual([]);
	});

	it('does not go with the switch off, no pick, or a press from a page open since before', async () => {
		await cant();
		await run(later(10), { ...MAIL, BAND_EMAILS: undefined });
		expect(sent()).toEqual([]);
		await cant({ on: false, now: later(11) });
		await cant({ now: later(12), reason: undefined, suggested: undefined });
		await run(later(20));
		expect(sent()).toEqual([]);
		// A form that never said they would be asked, or a leader writing it down for somebody.
		await cant({ on: false, now: later(21) });
		await cant({ now: later(22), told: undefined });
		await run(later(40));
		await cant({ on: false, now: later(41) });
		await cant({ now: later(42), recordedBy: 'Pat', told: undefined });
		await run(later(60));
		expect(sent()).toEqual([]);
		expect(asks()).toEqual([]);
	});

	it('goes to the guardian instead of a linked child', async () => {
		db.raw
			.prepare(
				`INSERT INTO guardian_links (guardian_rota, guardian_email, state, asked_name, jobs, asked_by, asked_at, child)
				 VALUES ('Avery', 'avery@example.org', 'linked', 'Quinn', '[]', 'Pat', '2026-11-01T00:00:00Z', 'Quinn')`
			)
			.run();
		await cant();
		await run();
		expect(sent().flatMap((m) => m.to)).toEqual(['avery@example.org']);
	});
});

describe('the answer to a band ask', () => {
	const asked = async () => {
		await cant();
		await run();
		return asks()[0].id;
	};

	it('a yes puts them on, confirmed, and settles it for the leaders', async () => {
		const id = await asked();
		expect((await leaderInbox(db, '2026-12-01')).declines).toHaveLength(1);
		expect(await askView(db, (await findAsk(db, id))!, later(20))).toMatchObject({
			closed: null,
			facts: { part: 'Piano/Keys', service: 'Contemporary', by: 'Bailey', date: SUNDAY }
		});
		const r = await answerWorshipAsk(db, id, 'yes', later(30));
		expect(r).toMatchObject({ ok: true });
		expect(await seated()).toBe('Quinn');
		expect((await leaderInbox(db, '2026-12-01')).declines).toEqual([]);
		// The same link again says so and changes nothing.
		expect((await answerWorshipAsk(db, id, 'no', later(31))).ok).toBe(false);
		expect(await seated()).toBe('Quinn');
	});

	it('a no leaves it with the leaders, who see it', async () => {
		const id = await asked();
		expect((await answerWorshipAsk(db, id, 'no', later(30))).ok).toBe(true);
		expect(await seated()).toBe('Bailey');
		const notes = await seatNotes(db, await band.listBandServices(db, SUNDAY, SUNDAY));
		expect(Object.values(notes)[0].suggested).toMatch(/^Quinn.* \(said no\)$/);
	});

	it.each([
		[
			'filled by a leader',
			() =>
				band.setBandSlot(db, {
					serviceKey: KEY,
					positionId: 'keys',
					seat: 1,
					person: 'Rowan',
					expected: 'Bailey',
					by: 'Pat'
				}),
			'Rowan'
		],
		['taken back', () => cant({ on: false, now: later(20) }), 'Bailey'],
		[
			'answered with a yes after all',
			() => setBandConfirm(db, { rota: 'Bailey', serviceKey: KEY, on: true, now: later(20) }),
			'Bailey'
		]
	])('an old link for a place %s says so kindly and changes nothing', async (_, change, who) => {
		const id = await asked();
		await change();
		const view = await askView(db, (await findAsk(db, id))!, later(25));
		expect(view.closed).toMatch(/Thank you/);
		expect(await answerWorshipAsk(db, id, 'yes', later(30))).toMatchObject({ ok: false });
		expect(await seated()).toBe(who);
	});

	it('closes by itself after two days', async () => {
		const id = await asked();
		const late = later(60 * 49);
		expect((await askView(db, (await findAsk(db, id))!, late)).closed).toBeTruthy();
		expect((await answerWorshipAsk(db, id, 'yes', late)).ok).toBe(false);
		expect(await seated()).toBe('Bailey');
	});

	it('says who had been asked when the person comes back, and nothing before the message went', async () => {
		await cant();
		expect(await askedBefore(db, 'Bailey', ask())).toBe('');
		await run();
		expect(await askedBefore(db, 'Bailey', ask())).toMatch(/^Quinn had already been asked/);
	});

	it('says after the press who will be asked, or that the leaders follow it up, never why', async () => {
		const quinn = { person: 'Quinn', first: 'Quinn' };
		const note = (told = true) => pickNote(db, 'Bailey', ask(), quinn, told, MAIL);
		expect(await note()).toBe('Quinn will be asked.');
		expect(await note(false)).toBe('The leaders will follow it up with Quinn.');
		expect(await pickNote(db, 'Bailey', ask(), 'gone', true, MAIL)).not.toMatch(/away|free|Quinn/);
		await setChoice(db, 'Quinn', 'band', 'off');
		expect(await note()).toBe('The leaders will follow it up with Quinn.');
	});

	it('the reason and the suggestion reach the leaders only', async () => {
		await cant();
		expect((await leaderInbox(db, '2026-12-01')).declines[0]).toMatchObject({
			reason: 'Secret wedding',
			suggested: 'Quinn'
		});
		// A page from before the form said so: the reason stays on the leaders' own pages.
		await cant({ on: false, now: later(1) });
		await cant({ now: later(2), told: undefined });
		expect((await leaderInbox(db, '2026-12-01')).declines[0].reason).toBeUndefined();
	});
});

describe('somebody already serving at that time', () => {
	it('is not offered and not asked', async () => {
		await cant();
		// Quinn is put on the sound desk at the same service.
		db.raw.prepare(`UPDATE services SET cont_sound = 'Quinn' WHERE date = ?`).run(SUNDAY);
		expect((await coverChoices(db, 'Bailey', ask())).people).toEqual([]);
		await run();
		expect(sent()).toEqual([]);
	});
});

describe('the choir email', () => {
	const no = (over = {}) =>
		setChoirSunday(db, {
			person: 'Bailey',
			date: SUNDAY,
			answer: 'no',
			reason: 'Secret wedding',
			suggested: 'Quinn',
			told: true,
			now: PRESSED,
			...over
		});
	beforeEach(async () => {
		for (const person of ['Bailey', 'Quinn', 'Avery'])
			await putOnChoir(db, { person, salt: SALT, by: 'Pat' });
	});

	it('offers the choir, asks the one picked once, and never says why', async () => {
		const c = await coverChoices(db, 'Bailey', { kind: 'choir', date: SUNDAY });
		expect(c.people.map((p) => p.label).sort()).toEqual(['Avery', 'Quinn']);
		await no();
		await runChoir();
		await runChoir(later(20));
		expect(sent()).toHaveLength(1);
		expect(sent()[0]).toMatchObject({
			to: ['quinn@example.org'],
			subject: 'Can you sing on December 13?'
		});
		expect(sent()[0].text).toContain('Bailey');
		expect(JSON.stringify(sent())).not.toMatch(/Secret|wedding/);
	});

	it('does not go when they have answered, switched it off, or a leader has', async () => {
		await no();
		await setChoirSunday(db, { person: 'Quinn', date: SUNDAY, answer: 'no' });
		await runChoir();
		await setChoirSunday(db, { person: 'Quinn', date: SUNDAY, answer: null });
		await setChoice(db, 'Quinn', 'choir', 'off');
		await runChoir();
		await setChoice(db, 'Quinn', 'choir', 'instant');
		await saveControl(db, 'choir-cover', { enabled: false, day: 0, hour: 9 });
		await runChoir();
		expect(sent()).toEqual([]);
	});

	it('a yes answers for them; an Undo first closes the link', async () => {
		await no();
		await runChoir();
		const id = asks()[0].id;
		expect((await choirSundays(db, [SUNDAY], SALT))[0].people).toContainEqual(
			expect.objectContaining({
				suggested: expect.stringContaining('asked, no answer yet')
			})
		);
		expect((await answerWorshipAsk(db, id, 'yes', later(20))).ok).toBe(true);
		expect((await choirAnswer(db, 'Quinn', SUNDAY))?.answer).toBe('yes');
	});

	it('an Undo after it went closes the link and changes nothing for them', async () => {
		await no();
		await runChoir();
		await no({ answer: 'yes', now: later(15) });
		const r = await answerWorshipAsk(db, asks()[0].id, 'yes', later(20));
		expect(r).toMatchObject({ ok: false });
		expect(await choirAnswer(db, 'Quinn', SUNDAY)).toBeNull();
	});
});
