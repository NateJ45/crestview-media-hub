// Band and choir "I can't" with someone who could do it instead (docs/REFERENCE.md "Band and choir:
// I can't"), over the real migrations and through the one sender: who may be picked, that one email
// goes to that person once, that it never says who or why, and every way it must not go. Fake fetch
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
const { setBandDecline } = await import('./band-member');
const { runBandMail } = await import('./band-mail');
const { runChoirMail } = await import('./choir-mail');
const { putOnChoir, setChoirSunday } = await import('./choir');
const { coverAsksOn, coverChoices, pickedCover } = await import('./worship-cover');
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
		...over
	});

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
	it('goes once to the person picked, and never says who or why', async () => {
		await cant();
		await run();
		const [m, ...rest] = sent();
		expect(rest).toEqual([]);
		expect(m.to).toEqual(['quinn@example.org']);
		expect(m.subject).toMatch(/^Can you do .*Keys on December 13\?$/);
		expect(JSON.stringify(m)).not.toMatch(/Bailey|Secret|wedding/);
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

describe('the choir email', () => {
	const no = (over = {}) =>
		setChoirSunday(db, {
			person: 'Bailey',
			date: SUNDAY,
			answer: 'no',
			reason: 'Secret wedding',
			suggested: 'Quinn',
			now: PRESSED,
			...over
		});
	beforeEach(async () => {
		for (const person of ['Bailey', 'Quinn', 'Avery'])
			await putOnChoir(db, { person, salt: SALT, by: 'Pat' });
	});

	it('offers the choir, asks the one picked once, and never says who or why', async () => {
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
		expect(JSON.stringify(sent())).not.toMatch(/Bailey|Secret|wedding/);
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
});
