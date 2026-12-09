// News, Academy and meeting emails and the Monday summary. Placeholder names, fake fetch.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Person, Snapshot } from '../rota-types';
import { createAnnouncement } from './announcements';
import { upsertSnapshot } from './db';
import { memoryD1 } from './d1-sqlite.testutil';
import { publish, saveDraft } from './documents';
import { setChoice } from './mail-optout';
import { markNewsSent } from './news-send';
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
		html: string;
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

function libraryPicture(id: string, release: boolean) {
	(db as unknown as { raw: { prepare(s: string): { run(...a: unknown[]): void } } }).raw
		.prepare(
			`INSERT INTO media (id, name, alt, mime, width, height, sizes, bytes, release_on_file, release_by, release_at, created_at, created_by, updated_at, updated_by)
			 VALUES (?, ?, 'A plain graphic', 'image/jpeg', 1920, 1080, '[640,1920]', 1000, ?, ?, ?, '2026-12-01', 'x', '2026-12-01', 'x')`
		)
		.run(id, id, release ? 1 : 0, release ? 'Jess' : '', release ? '2026-12-01' : null);
}

async function newsItem(
	title: string,
	body = 'Placeholder words.',
	audience = 'all',
	cover?: { ref: string; noPeople?: boolean }
) {
	const made = await createAnnouncement(db, title, 'Pat', THU);
	if (!made.ok) throw new Error(made.problem);
	await saveDraft(
		db,
		made.doc.id,
		{
			title,
			body,
			meta: {
				audience,
				pinUntil: null,
				...(cover ? { cover: cover.ref, coverNoPeople: !!cover.noPeople } : {})
			},
			note: 'new'
		},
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

	it('never emails a post nobody sent to the team', async () => {
		await newsItem('Placeholder news');
		expect(await run({}, THU)).toBe(0);
		expect(await run({ MAIL_NEWS: 'on', MAIL_DIGEST: 'on' }, MON)).toBe(0);
		expect(sent()).toHaveLength(0);
	});

	it('emails a sent post once to everyone it is for, in the leader’s words', async () => {
		const slug = await newsItem(
			'Placeholder news',
			'First paragraph.\n\nBring these:\n\n- A cable\n- A <b>pen</b>\n\n## A heading\n\nSee [the guide](https://example.org/guide).'
		);
		expect(await markNewsSent(db, { slug, by: 'Pat', recipients: 2 }, THU)).toBe(true);
		expect(await run({}, THU)).toBe(2);
		const mails = sent();
		expect(mails.map((m) => m.to[0]).sort()).toEqual(['pat@example.org', 'sam@example.org']);
		expect(mails[0].subject).toBe('Placeholder news');
		expect(mails[0].text).toContain('First paragraph.');
		expect(mails[0].text).toContain('- A cable');
		expect(mails[0].text).toContain('the guide (https://example.org/guide)');
		expect(mails[0].text).toContain(`https://hub.example.org/my/news/${slug}`);
		expect(mails[0].text).toContain('turn team news emails off');
		// Words are text only: markup typed in a post is escaped, never passed through.
		const html = sent()[0] as unknown as { html: string };
		expect(html.html).not.toContain('<b>pen</b>');
		expect(html.html).toContain('&lt;b&gt;pen&lt;/b&gt;');
		// Once: a second pass sends nothing and the send is finished.
		expect(await run({}, THU)).toBe(0);
		const row = await db
			.prepare(`SELECT done_at FROM news_sends WHERE slug = ?`)
			.bind(slug)
			.first<{ done_at: string | null }>();
		expect(row?.done_at).toBeTruthy();
	});

	it('sends a post at most once, however often it is sent or republished', async () => {
		const slug = await newsItem('Placeholder news');
		expect(await markNewsSent(db, { slug, by: 'Pat', recipients: 2 }, THU)).toBe(true);
		expect(await markNewsSent(db, { slug, by: 'Sam', recipients: 9 }, MON)).toBe(false);
		const rows = await db
			.prepare(`SELECT COUNT(*) AS n, MIN(by_person) AS by FROM news_sends`)
			.first<{ n: number; by: string }>();
		expect(rows).toEqual({ n: 1, by: 'Pat' });
	});

	it('shows a post’s cover across the top only when the picture is public-ready', async () => {
		libraryPicture('cover-ready', true);
		libraryPicture('cover-private', false);
		const withCover = await newsItem('Placeholder news', 'Words.', 'all', {
			ref: 'media:cover-ready'
		});
		// A leader's "nobody is in it" tick is enough in the hub, never in an email.
		const privateCover = await newsItem('Placeholder private', 'Words.', 'all', {
			ref: 'media:cover-private',
			noPeople: true
		});
		const noCover = await newsItem('Placeholder plain');
		for (const slug of [withCover, privateCover, noCover])
			await markNewsSent(db, { slug, by: 'Pat', recipients: 2 }, THU);
		await run({}, THU);
		const bySubject = (s: string) => sent().filter((m) => m.subject === s);
		const ready = bySubject('Placeholder news');
		expect(ready.length).toBe(2);
		expect(ready[0].html).toContain('https://hub.example.org/media/cover-ready/640.jpg');
		// The plain-text twin skips the picture.
		expect(ready[0].text).not.toContain('cover-ready');
		for (const subject of ['Placeholder private', 'Placeholder plain'])
			for (const m of bySubject(subject)) {
				expect(m.html).not.toContain('/media/cover-private');
				expect(m.html).not.toContain('/media/cover-ready');
			}
	});

	it('leaves out someone who turned team news emails off', async () => {
		const slug = await newsItem('Placeholder news');
		await markNewsSent(db, { slug, by: 'Pat', recipients: 2 }, THU);
		await setChoice(db, 'Pat', 'news', 'off');
		expect(await run({}, THU)).toBe(1);
		expect(sent()[0].to).toEqual(['sam@example.org']);
	});

	it('emails only the people the post is for', async () => {
		const slug = await newsItem('Placeholder worship news', 'Words.', 'worship');
		await markNewsSent(db, { slug, by: 'Pat', recipients: 0 }, THU);
		expect(await run({}, THU)).toBe(0);
		expect(sent()).toHaveLength(0);
	});

	it('skips someone with no address, and never mails a made-up child address', async () => {
		const snap = structuredClone(fixture) as unknown as Snapshot;
		const noAddress = { ...person('Jordan'), email: '' };
		const synthetic = { ...person('Casey'), email: 'child-1@child.invalid' };
		snap.people = [person('Sam'), noAddress, synthetic];
		await upsertSnapshot(db, snap);
		const slug = await newsItem('Placeholder news');
		await markNewsSent(db, { slug, by: 'Pat', recipients: 3 }, THU);
		expect(await run({}, THU)).toBe(1);
		expect(sent().map((m) => m.to[0])).toEqual(['sam@example.org']);
	});

	it('sends a bounded batch a pull and finishes on the pull after', async () => {
		const snap = structuredClone(fixture) as unknown as Snapshot;
		snap.people = Array.from({ length: 30 }, (_, i) => person(`Person${i}x`));
		await upsertSnapshot(db, snap);
		const slug = await newsItem('Placeholder news');
		await markNewsSent(db, { slug, by: 'Pat', recipients: 30 }, THU);
		expect(await run({}, THU)).toBe(25);
		const waiting = await db
			.prepare(`SELECT done_at FROM news_sends WHERE slug = ?`)
			.bind(slug)
			.first<{ done_at: string | null }>();
		expect(waiting?.done_at).toBeNull();
		expect(await run({}, THU)).toBe(5);
		expect(await run({}, THU)).toBe(0);
		expect(sent()).toHaveLength(30);
	});

	it('with no sender sends nothing, throws nothing, and waits', async () => {
		const slug = await newsItem('Placeholder news');
		await markNewsSent(db, { slug, by: 'Pat', recipients: 2 }, THU);
		const none = { MAIL_API_KEY: undefined, MAIL_FROM: undefined } as Partial<RoundupEnv>;
		expect(await run(none, THU)).toBe(0);
		expect(sent()).toHaveLength(0);
		const row = await db
			.prepare(`SELECT done_at FROM news_sends WHERE slug = ?`)
			.bind(slug)
			.first<{ done_at: string | null }>();
		expect(row?.done_at).toBeNull();
		// A sender turns up later: the waiting send goes out.
		expect(await run({}, THU)).toBe(2);
	});

	it('is off when the master secret says off, and holds a send until morning', async () => {
		const slug = await newsItem('Placeholder news');
		await markNewsSent(db, { slug, by: 'Pat', recipients: 2 }, THU);
		expect(await run({ MAIL_NEWS: 'off' }, THU)).toBe(0);
		expect(await run({}, new Date('2027-03-05T03:00:00Z'))).toBe(0);
		expect(sent()).toHaveLength(0);
	});

	it('keeps no name, address or words in its claims', async () => {
		const slug = await newsItem('Placeholder news', 'Secret placeholder words.');
		await markNewsSent(db, { slug, by: 'Pat', recipients: 2 }, THU);
		await run({}, THU);
		const rows = await db.prepare(`SELECT * FROM member_mail`).all();
		const dump = JSON.stringify(rows.results);
		expect(dump).not.toContain('example.org');
		expect(dump).not.toContain('Secret placeholder words');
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
});
