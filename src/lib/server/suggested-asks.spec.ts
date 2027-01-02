// The AV half of "ask the person suggested" (docs/REFERENCE.md "Asking the person suggested"; the band
// and choir half is worship-cover.spec.ts): one email with the facts and no reason, through the hub's
// own cover ask, every way it must not go, two special services on one date, and old links. Real
// migrations, the fixture rota (placeholder names) and a fake fetch: nothing leaves this file.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { SlotKey, Snapshot } from '#lib/rota-types.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { TOLD } from '#lib/cant-words.js';
import { pushable } from '#lib/push-rules.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';

const env = vi.hoisted(() => {
	const e: Record<string, unknown> = { DB: null, BETTER_AUTH_SECRET: 'test-salt-not-real' };
	(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
		env: e
	};
	return e;
});
const { askView, avPickNote, findAsk } = await import('./suggested-asks');
const { answerRequest, askToCover, coverForPerson, myRequests } = await import('./requests');
const { runSundayMail } = await import('./sunday-mail');
const { backAfterAll } = await import('./back-after-all');
const { cantMakeIt } = await import('./team-actions');
const { getService } = await import('./db');
const { refreshMirror } = await import('./sync');
const { callAction } = await import('./sheet');
const { setChoice } = await import('./mail-optout');
const { saveControl } = await import('./email-controls');
const { saveHubSettings } = await import('./hub-settings');
const { startCascade } = await import('./cover-cascade');
const { addAway } = await import('./away-store');
const { teamOfTag } = await import('./reply-to');
const { forYou } = await import('./for-you');
type Deps = import('./team-actions').Deps;
type Env = import('./sunday-mail').SundayMailEnv;

const MAIL = {
	MAIL_COVER: 'on',
	MAIL_API_KEY: 'test-key-not-real',
	MAIL_FROM: 'Crestview Media <media@example.org>',
	LINK_SECRET: 'test-link-secret-not-real',
	PUBLIC_ORIGIN: 'https://hub.example.org',
	ADMIN_EMAILS: ''
} as Env;
const TODAY = '2026-11-18';
/** A Wednesday, 10 am at the church. */
const PRESSED = new Date('2026-11-18T15:00:00Z');
const later = (minutes: number) => new Date(PRESSED.getTime() + minutes * 60_000);
// Pat is on Traditional Sound on 22 November.
const ROW = '2026-11-22';
const SLOT: SlotKey = 'tradSound';

let db: ReturnType<typeof memoryD1>;
let fetcher: ReturnType<typeof vi.fn>;
let who = '';
/** The new question only: the person who stepped down may get "your day is covered" too. */
const sent = () =>
	(
		fetcher.mock.calls.map((c) => JSON.parse((c[1] as RequestInit).body as string)) as {
			to: string[];
			subject: string;
			text: string;
		}[]
	).filter((m) => /Can you/.test(m.subject));
const run = (now = later(10), e: Env = MAIL) =>
	runSundayMail(db, e, now, { fetch: fetcher as unknown as typeof fetch });
const deps = (): Deps => ({
	db,
	sheet: { DB: db },
	refresh: () => refreshMirror({ DB: db }, { force: true, who: 'test' })
});
const asks = () =>
	db.raw
		.prepare(`SELECT id, service_id, slot, asked, asked_by, status, outcome FROM slot_requests`)
		.all() as { id: string; service_id: string; asked: string; status: string }[];
const holder = async (id = ROW, slot = SLOT) => (await getService(db, id))!.slots[slot];
const mail = (person: string) => `${person.toLowerCase()}@example.com`;

/** "I can't make it" from the form, pressed at `at`. */
async function cant(
	o: { person?: string; id?: string; slot?: SlotKey; pick?: string; told?: boolean; at?: Date } = {}
) {
	const { person = 'Pat', id = ROW, slot = SLOT, pick = who, told = true, at = PRESSED } = o;
	const r = await cantMakeIt(
		deps(),
		person,
		id,
		'Secret wedding',
		TODAY,
		{ [slot]: pick },
		null,
		told
	);
	expect(r.ok).toBe(true);
	db.raw
		.prepare(
			`UPDATE declines SET at = ? WHERE person = ? AND service_id = ? AND returned_at IS NULL`
		)
		.run(at.toISOString(), person, id);
}
async function put(id: string, slot: SlotKey, value: string) {
	const r = await callAction({ DB: db }, {
		action: 'setSlot',
		by: 'Nathan',
		id,
		slot,
		value
	} as never);
	expect(r.ok).toBe(true);
	await refreshMirror({ DB: db }, { force: true, who: 'test' });
}
const answer = (a: 'yes' | 'no', at = later(30), id = asks()[0].id, person = who) =>
	answerRequest(deps(), person, id, a, TODAY, at.toISOString());

beforeEach(async () => {
	db = memoryD1();
	env.DB = db;
	fetcher = vi.fn(async () => new Response('{"id":"x"}'));
	await seedRota(db, structuredClone(fixture) as unknown as Snapshot);
	const cover = await coverForPerson(db, 'Pat', TODAY);
	who = cover[ROW]![SLOT]![0].name;
});

describe('the AV ask', () => {
	it('goes once, with the facts and who suggested them, and never the reason', async () => {
		await cant();
		await run();
		await run(later(20));
		expect(sent()).toHaveLength(1);
		const [m] = sent();
		expect(m.to).toEqual([mail(who)]);
		expect(m.subject).toBe('Can you do Sound on November 22?');
		for (const w of [
			'Suggested by',
			'Pat',
			'Sound',
			'Traditional',
			'Time',
			'/go/ask/',
			'/go/stop/'
		])
			expect(m.text).toContain(w);
		expect(JSON.stringify(m)).not.toMatch(/Secret|wedding/);
		expect(teamOfTag('av-cover')).not.toBe('worship');
		// Asked, not put on.
		expect(await holder()).toBe('');
	});

	it('is in their hub too, but never a second message on the phone', async () => {
		await cant();
		await run();
		expect((await myRequests(db, who, TODAY, later(11).toISOString()))[0]).toMatchObject({
			suggested: true,
			askedBy: 'Pat'
		});
		const { items } = await forYou(db, {
			rota: who,
			roles: ['volunteer'],
			today: TODAY,
			now: later(11).toISOString()
		});
		const item = items.find((i) => i.detail.includes('Pat suggested you'))!;
		expect(item).toBeTruthy();
		expect(pushable(item)).toBe(false);
	});

	it('waits a few minutes, so coming back first asks nobody', async () => {
		await cant();
		await run(later(2));
		expect((await backAfterAll(deps(), 'Pat', ROW, TODAY, later(3).toISOString())).ok).toBe(true);
		await run(later(10));
		expect(sent()).toEqual([]);
		expect(asks()).toEqual([]);
	});

	it('coming back after it went closes the ask and says so', async () => {
		await cant();
		await run();
		const r = await backAfterAll(deps(), 'Pat', ROW, TODAY, later(20).toISOString());
		expect(r.message).toContain(`${who} had already been asked`);
		expect((await answer('yes')).ok).toBe(false);
		expect(await holder()).toBe('Pat');
		// Changing their mind again asks nobody twice.
		await cant({ at: later(40) });
		await run(later(60));
		expect(sent()).toHaveLength(1);
	});

	it.each<[string, () => unknown, Env?]>([
		['the switch is off', () => {}, { ...MAIL, MAIL_COVER: undefined } as Env],
		[
			'a leader turned this email off',
			() => saveControl(db, 'av-cover', { enabled: false, day: 0, hour: 9 })
		],
		['they have rota emails off', () => setChoice(db, who, 'rota', 'off')],
		[
			'they are away by then',
			() =>
				addAway(db, {
					person: who,
					kind: 'date',
					from: ROW,
					to: ROW,
					by: who,
					source: 'self'
				} as never)
		],
		['a leader has filled it', () => put(ROW, SLOT, 'Alex')],
		['it is not needed any more', () => put(ROW, SLOT, '—')],
		['they are serving at that time by then', () => put(ROW, 'tradStream', who)]
	])('does not go when %s', async (_, change, e) => {
		await cant();
		await change();
		await run(later(10), e);
		expect(sent()).toEqual([]);
		expect(asks()).toEqual([]);
	});

	it('does not go from a form that never said so, or long after', async () => {
		await cant({ told: false });
		await run();
		expect(sent()).toEqual([]);
		db.raw.prepare(`UPDATE declines SET told = ${TOLD}`).run();
		await run(later(60 * 72));
		expect(sent()).toEqual([]);
	});

	it('in test mode goes to the test address only', async () => {
		await cant();
		await run(later(10), { ...MAIL, MAIL_TEST_TO: 'test@example.org' } as Env);
		expect(sent().flatMap((m) => m.to)).not.toContain(mail(who));
	});

	it('goes to the guardian instead of a linked child', async () => {
		db.raw
			.prepare(
				`INSERT INTO guardian_links (guardian_rota, guardian_email, state, asked_name, jobs, asked_by, asked_at, child)
				 VALUES ('Morgan', 'morgan@example.com', 'linked', ?, '[]', 'Pat', '2026-11-01T00:00:00Z', ?)`
			)
			.run(who, who);
		await cant();
		await run();
		expect(sent().flatMap((m) => m.to)).toEqual(['morgan@example.com']);
	});
});

describe('never two asks for one place', () => {
	const cascadeOn = () =>
		saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, coverCascade: true }, 'Ask in turn', 'Pat');

	it('"Ask in turn" passes over somebody who had this message', async () => {
		await cascadeOn();
		await cant();
		await run();
		expect((await answer('no')).ok).toBe(true);
		await startCascade(db, 'Nathan', { serviceId: ROW, slot: SLOT }, later(60));
		expect(asks().filter((a) => a.asked === who)).toHaveLength(1);
	});

	it('and this one waits while somebody is being asked in turn, or by a leader', async () => {
		await cascadeOn();
		await cant();
		await startCascade(db, 'Nathan', { serviceId: ROW, slot: SLOT }, later(4));
		await run();
		expect(sent().filter((m) => m.text.includes('Suggested by'))).toEqual([]);
		expect(asks()).toHaveLength(1);
	});

	it('a leader’s own ask is the email it always was', async () => {
		await cant({ told: false });
		const r = await askToCover(
			db,
			'Nathan',
			{ serviceId: ROW, slot: SLOT, asked: who, candidates: [who] },
			TODAY,
			PRESSED.toISOString()
		);
		expect(r.ok).toBe(true);
		await run();
		expect(sent()).toHaveLength(1);
		expect(sent()[0].text).not.toContain('Suggested by');
	});
});

describe('the answer', () => {
	it('a yes puts them on; the same link again changes nothing', async () => {
		await cant();
		await run();
		expect((await answer('yes')).ok).toBe(true);
		expect(await holder()).toBe(who);
		expect((await answer('no')).ok).toBe(false);
		expect(await holder()).toBe(who);
	});

	it('an old link for a place filled or not needed says so kindly', async () => {
		await cant();
		await run();
		const { id } = asks()[0];
		expect(await askView(db, (await findAsk(db, id))!, later(15))).toMatchObject({
			closed: null,
			facts: { part: 'Sound', date: ROW, by: 'Pat' }
		});
		await put(ROW, SLOT, 'Alex');
		const view = await askView(db, (await findAsk(db, id))!, later(20));
		expect(view.closed).toBeTruthy();
		expect((await answer('yes')).ok).toBe(false);
		expect(await holder()).toBe('Alex');
	});

	it('an old link for a place that is not on the rota any more still opens', async () => {
		await cant();
		await run();
		const { id } = asks()[0];
		await db.prepare(`UPDATE slot_requests SET slot = 'gone' WHERE id = ?`).bind(id).run();
		const view = await askView(db, (await findAsk(db, id))!, later(15));
		expect(view.closed).toBeTruthy();
		expect(view.facts).toBeNull();
	});

	it('keeps two special services on one date apart', async () => {
		const [first, second] = ['2026-12-24', '2026-12-24#2'];
		const cover = await coverForPerson(db, 'Robin', TODAY);
		const pick = cover[second]![SLOT]![0].name;
		await cant({ person: 'Robin', id: second, pick });
		await run();
		expect(asks()).toEqual([expect.objectContaining({ service_id: second, asked: pick })]);
		expect((await answer('yes', later(30), asks()[0].id, pick)).ok).toBe(true);
		expect([await holder(first), await holder(second)]).toEqual(['Pat', pick]);
	});
});

describe('the words after the press', () => {
	const form = (o: Record<string, string>) => {
		const f = new FormData();
		for (const [k, v] of Object.entries(o)) f.set(k, v);
		return f;
	};
	const note = (f: FormData, kept: Partial<Record<SlotKey, string>> = { [SLOT]: who }) =>
		avPickNote(db, MAIL, ROW, f, kept);

	it('says who will be asked, or that the leaders follow it up, and never why', async () => {
		const told = { [`suggest_${SLOT}`]: who, told: String(TOLD) };
		expect(await note(form(told))).toBe(`${who} will be asked.`);
		expect(await note(form({ [`suggest_${SLOT}`]: who }))).toBe(
			`The leaders will follow it up with ${who}.`
		);
		expect(await note(form(told), {})).not.toMatch(new RegExp(`away|${who}`));
		await setChoice(db, who, 'rota', 'off');
		expect(await note(form(told))).toBe(`The leaders will follow it up with ${who}.`);
	});

	it('says nothing about a Creative pick', async () => {
		expect(
			await note(form({ suggest_photo: 'Casey', told: String(TOLD) }), { photo: 'Casey' })
		).toBe('');
	});
});
