// News, Academy and meeting emails and the Monday summary. Placeholder names, fake fetch.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Person, Snapshot } from '../rota-types';
import { createAnnouncement } from './announcements';
import { upsertSnapshot } from './db';
import { memoryD1 } from './d1-sqlite.testutil';
import { publish, saveDraft } from './documents';
import { setChoice } from './mail-optout';
import { runRoundupMail, type RoundupEnv } from './roundup-mail';

const BASE = {
	MAIL_API_KEY: 'test-key-not-real',
	MAIL_FROM: 'Crestview Media <media@example.org>',
	LINK_SECRET: 'test-link-secret-not-real',
	PUBLIC_ORIGIN: 'https://hub.example.org'
} as RoundupEnv;
// 10 am at the church: Thursday 4 and Monday 8 March 2027.
const THU = new Date('2027-03-04T15:00:00Z');
const MON = new Date('2027-03-08T15:00:00Z');

let db: ReturnType<typeof memoryD1>;
let fetcher: ReturnType<typeof vi.fn>;
const sent = () =>
	fetcher.mock.calls.map((c) => JSON.parse((c[1] as RequestInit).body as string)) as {
		to: string[];
		subject: string;
		text: string;
	}[];
const run = (env: Partial<RoundupEnv>, now: Date) =>
	runRoundupMail(db, { ...BASE, ...env }, now, { fetch: fetcher as unknown as typeof fetch });

const person = (rota: string): Person => ({
	...(structuredClone((fixture as unknown as Snapshot).people[0]) as Person),
	rota,
	full: `${rota} Example`,
	email: `${rota.toLowerCase()}@example.org`,
	status: 'On rota',
	guardian: ''
});

async function newsItem(title: string) {
	const made = await createAnnouncement(db, title, 'Pat', THU);
	if (!made.ok) throw new Error(made.problem);
	await saveDraft(
		db,
		made.doc.id,
		{ title, body: 'Placeholder words.', meta: { audience: 'all' }, note: 'new' },
		'Pat',
		THU
	);
	await publish(db, made.doc.id, 'Pat', 'new', THU);
	return made.doc.slug;
}

beforeEach(async () => {
	db = memoryD1();
	fetcher = vi.fn(async () => new Response('{"id":"x"}'));
	const snap = structuredClone(fixture) as unknown as Snapshot;
	snap.people = [person('Sam'), person('Pat')];
	await upsertSnapshot(db, snap);
});

describe('roundup mail', () => {
	it('does nothing with every switch off', async () => {
		await newsItem('Placeholder news');
		expect(await run({}, THU)).toBe(0);
		expect(sent()).toHaveLength(0);
	});

	it('holds news for Monday, sends it once, and nothing the next time', async () => {
		await newsItem('Placeholder news');
		const on = { MAIL_NEWS: 'on', MAIL_DIGEST: 'on' };
		await run(on, THU);
		expect(sent()).toHaveLength(0);
		expect(await run(on, MON)).toBe(2);
		expect(sent()[0].subject).toBe('Your Monday summary');
		expect(sent()[0].text).toContain('Placeholder news');
		expect(await run(on, MON)).toBe(0);
	});

	it('leaves out a line whose setting was turned off, and sends no empty summary', async () => {
		await newsItem('Placeholder news');
		const on = { MAIL_NEWS: 'on', MAIL_DIGEST: 'on' };
		await run(on, THU);
		await setChoice(db, 'Sam', 'news', 'off');
		await setChoice(db, 'Pat', 'digest', 'off');
		expect(await run(on, MON)).toBe(0);
		expect(sent()).toHaveLength(0);
	});

	it('"Email now" reaches people on weekly the same day, not those on off', async () => {
		const slug = await newsItem('Urgent placeholder');
		await db
			.prepare(`INSERT INTO news_email_now (slug, by_person, at) VALUES (?, 'Pat', ?)`)
			.bind(slug, THU.toISOString())
			.run();
		await setChoice(db, 'Pat', 'news', 'off');
		expect(await run({ MAIL_NEWS: 'on' }, THU)).toBe(1);
		expect(sent()[0].to).toEqual(['sam@example.org']);
		expect(await run({ MAIL_NEWS: 'on' }, THU)).toBe(0);
	});

	it('tells a person what they were given, never who gave it', async () => {
		await db
			.prepare(
				`INSERT INTO learning_assigned (id, batch, kind, ref, title, person, by_person, created_at)
				 VALUES ('a1', 'b1', 'guide', 'g', 'Placeholder guide', 'Sam', 'Pat', ?)`
			)
			.bind(THU.toISOString())
			.run();
		await setChoice(db, 'Sam', 'academy', 'instant');
		expect(await run({ MAIL_ACADEMY: 'on' }, THU)).toBe(1);
		expect(sent()[0].subject).toBe('Something to learn: Placeholder guide');
		expect(sent()[0].text).not.toContain('Pat');
	});

	it('never sends an old thing when first switched on', async () => {
		await newsItem('Old placeholder');
		await run({ MAIL_NEWS: 'on' }, new Date('2027-03-20T15:00:00Z'));
		const rows = await db.prepare(`SELECT COUNT(*) AS n FROM member_mail`).first<{ n: number }>();
		expect(rows?.n).toBe(0);
	});
});
