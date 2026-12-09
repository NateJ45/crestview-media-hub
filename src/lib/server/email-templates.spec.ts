// The short emails' editable words: checks, defaults, filled-in words, the builders using
// them (fixed live parts always there), pinned Team news in the Wednesday email, and the
// signed POST /api/emails the Sheet's script calls (dormant). Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import {
	EMAIL_DEFAULTS,
	checkEmailCopy,
	fillTokens,
	paragraphs,
	readEmailCopy
} from '#lib/email-templates.js';
import { createAnnouncement } from './announcements';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { createDocument, publish, saveDraft } from './documents';
import { handleEmails, listSends } from './email-api';
import { emailCopyFor, loadEmailPreview } from './email-preview-data';
import { buildFriday, buildWednesday, type PreviewRow } from './email-previews';
import { sign } from './sheet';
import type { MyJob } from './team-sundays';

const row: PreviewRow = {
	date: '2026-11-29',
	special: false,
	note: '',
	times: [{ service: 'Traditional', time: '9:30' }]
};
const job: MyJob = {
	slot: 'tradSound',
	role: 'Sound',
	service: 'Traditional',
	tone: 'sound',
	time: '9:30',
	arrive: '8:45',
	room: 'Main Sanctuary'
};

describe('the editable words', () => {
	it('defaults to the subjects the emails had before', () => {
		expect(readEmailCopy('wednesday', null)).toEqual(EMAIL_DEFAULTS.wednesday);
		expect(readEmailCopy('friday', { subject: '  ' }).subject).toBe(EMAIL_DEFAULTS.friday.subject);
		expect(readEmailCopy('monthly', { subject: 'Hi {month}', intro: 7 })).toEqual({
			subject: 'Hi {month}',
			intro: '',
			closing: EMAIL_DEFAULTS.monthly.closing
		});
	});
	it('refuses an empty, long or multi-line subject and unknown curly words', () => {
		const ok = { subject: 'This Sunday, {date}', intro: 'Hi {firstName}', closing: '' };
		expect(checkEmailCopy('wednesday', ok)).toBeNull();
		expect(checkEmailCopy('wednesday', { ...ok, subject: '' })?.field).toBe('subject');
		expect(checkEmailCopy('wednesday', { ...ok, subject: 'x'.repeat(121) })?.field).toBe('subject');
		expect(checkEmailCopy('wednesday', { ...ok, closing: 'See you {month}' })).toMatchObject({
			field: 'closing'
		});
		expect(checkEmailCopy('wednesday', { ...ok, subject: 'Team in {month}' })?.field).toBe(
			'subject'
		);
		expect(checkEmailCopy('wednesday', { ...ok, intro: 'x'.repeat(1201) })?.field).toBe('intro');
	});
	it('fills known words and splits paragraphs on blank lines', () => {
		expect(fillTokens('Hi {firstName}, {nope}', { firstName: 'Sam' })).toBe('Hi Sam, {nope}');
		expect(paragraphs('One\nline\n\n  Two \r\n\r\nThree')).toEqual(['One line', 'Two', 'Three']);
	});
});

describe('the builders with words and news', () => {
	const copy = {
		subject: 'Sunday {date} for {firstName}',
		intro: 'Hello {firstName}.\n\nA second line <b>bold</b>.',
		closing: 'Thank you, Pat'
	};
	it('puts the opening after the heading and the closing after the buttons, escaped', () => {
		const e = buildWednesday({ row, jobs: [job], open: 0, links: {}, name: 'Sam', copy });
		expect(e.subject).toBe('Sunday November 29 for Sam');
		expect(e.html).toContain('Hello Sam.');
		expect(e.html).toContain('&lt;b&gt;bold&lt;/b&gt;');
		expect(e.html).not.toContain('<b>bold</b>');
		const at = (s: string) => e.text.indexOf(s);
		expect(at('THIS SUNDAY')).toBeLessThan(at('Hello Sam.'));
		expect(at("I'll be there")).toBeLessThan(at('Thank you, Pat'));
	});
	it('keeps every live part whatever the words say', () => {
		const e = buildFriday({
			name: 'Sam',
			row,
			jobs: [job],
			links: {},
			copy: { ...copy, intro: '' }
		});
		expect(e?.text).toContain('Sound, Traditional');
		expect(e?.text).toContain('Arrive by 8:45 am');
		expect(e?.text).toContain('Open my checklist');
	});
	it('lists pinned Team news with links in the Wednesday email', () => {
		const e = buildWednesday({
			row,
			jobs: [],
			open: 0,
			links: {},
			news: [{ title: 'New <mics>', href: 'https://hub.example.test/my/news/abc' }],
			newsHref: 'https://hub.example.test/my/news'
		});
		expect(e.html).toContain('Team news');
		expect(e.html).toContain('New &lt;mics&gt;');
		expect(e.text).toContain('- New <mics>: https://hub.example.test/my/news/abc');
		expect(e.subject).toBe('This Sunday, November 29');
	});
});

const SECRET = 'test-sheet-secret-not-real';
const NOW = Date.parse('2026-11-25T15:00:00Z');
const ENV = { LINK_SECRET: 'test-link-secret-not-real', PUBLIC_ORIGIN: 'https://hub.example.test' };

describe('with the fixture rota', () => {
	let db: ReturnType<typeof memoryD1>;
	beforeEach(async () => {
		db = memoryD1();
		await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
	});
	const env = (over: Record<string, unknown> = {}) => ({
		...ENV,
		SHEET_SECRET: SECRET,
		DB: db as unknown as D1Database,
		...over
	});

	async function publishCopy(subject: string, intro = '') {
		const d = await createDocument(
			db,
			{ kind: 'email', slug: 'wednesday', title: 'Wednesday' },
			'Pat'
		);
		if (!d.ok) throw new Error(d.problem);
		await saveDraft(
			db,
			d.doc.id,
			{ title: 'Wednesday', meta: { subject, intro, closing: '' } },
			'Pat'
		);
		return d.doc;
	}

	it('uses the published words only; a draft changes nothing', async () => {
		const doc = await publishCopy('Draft subject {date}');
		expect((await emailCopyFor(db, 'wednesday')).subject).toBe(EMAIL_DEFAULTS.wednesday.subject);
		await publish(db, doc.id, 'Pat');
		expect((await emailCopyFor(db, 'wednesday')).subject).toBe('Draft subject {date}');
	});

	it('previews the editor words for a chosen person', async () => {
		const p = await loadEmailPreview(db as unknown as D1Database, ENV, {
			viewerRota: 'Pat',
			person: 'Jordan',
			kind: 'wednesday',
			today: '2026-11-25',
			url: new URL('https://hub.example.test/admin/emails/wednesday'),
			copy: { subject: 'Hello {firstName}', intro: 'Words here', closing: '' }
		});
		expect(p.preview?.subject).toBe('Hello Jordan');
		expect(p.preview?.html).toContain('Words here');
	});

	async function call(payload: unknown, secret = SECRET, e = env()) {
		const s = await sign(secret, JSON.stringify(payload), NOW);
		const req = new Request('https://hub.example.test/api/emails', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(s)
		});
		const res = await handleEmails(e as never, req, NOW);
		return { status: res.status, body: (await res.json()) as Record<string, unknown> };
	}

	it("builds each person's email with their links, the words and the pinned news", async () => {
		const doc = await publishCopy('This Sunday, {date}', 'Hi {firstName}');
		await publish(db, doc.id, 'Pat');
		const a = await createAnnouncement(db, 'Pinned note', 'Pat');
		if (!a.ok) throw new Error(a.problem);
		await saveDraft(
			db,
			a.doc.id,
			{ title: 'Pinned note', body: 'x', meta: { audience: 'all', pinUntil: '2026-12-31' } },
			'Pat'
		);
		await publish(db, a.doc.id, 'Pat');

		const r = await call({
			kind: 'wednesday',
			purpose: 'preview',
			people: [
				{ person: 'Jordan', service: '2026-11-29' },
				{ person: 'Riley', service: '2026-11-29' },
				{ person: 'Jordan', service: '2026-11-22' },
				{ person: 'Jordan', service: '2099-01-01' }
			]
		});
		expect(r.status).toBe(200);
		const emails = r.body.emails as Record<string, string>[];
		expect(emails[0].subject).toBe('This Sunday, November 29');
		expect(emails[0].html).toContain('Hi Jordan');
		expect(emails[0].html).toContain('/go/confirm/');
		expect(emails[0].html).toContain('https://hub.example.test/my/news/');
		// What the script would send is unchanged: the link is in the previews only.
		expect(JSON.stringify(emails)).not.toContain('View in the hub');
		// Riley stands by that day: only the "See this Sunday" link.
		expect(emails[1].html).toContain('/go/sunday/');
		expect(emails[1].html).not.toContain('/go/confirm/');
		expect(emails[2]).toMatchObject({ none: 'past' });
		expect(emails[3]).toMatchObject({ none: 'no_row' });
		const sends = await listSends(db as unknown as D1Database);
		expect(sends).toHaveLength(1);
		expect(sends[0]).toMatchObject({
			kind: 'wednesday',
			purpose: 'preview',
			people: 4,
			built: 2,
			subject: 'This Sunday, {date}'
		});
		expect(JSON.stringify(sends)).not.toContain('Jordan');
	});

	it('gives no Friday reminder to someone without a job', async () => {
		const r = await call({
			kind: 'friday',
			purpose: 'send',
			people: [{ person: 'Riley', service: '2026-11-29' }]
		});
		expect((r.body.emails as unknown[])[0]).toMatchObject({ none: 'not_on' });
	});

	it('refuses a bad signature, bad input or no link secret, and writes nothing', async () => {
		const good = { kind: 'wednesday', purpose: 'send', people: [] };
		expect((await call(good, 'wrong-secret')).status).toBe(401);
		expect((await call({ ...good, kind: 'weekly' })).status).toBe(400);
		expect((await call({ ...good, purpose: 'blast' })).status).toBe(400);
		expect((await call({ ...good, people: [{ person: 1 }] })).status).toBe(400);
		const many = Array.from({ length: 101 }, () => ({ person: 'Sam', service: '2026-11-29' }));
		expect((await call({ ...good, people: many })).status).toBe(413);
		expect((await call(good, SECRET, env({ LINK_SECRET: undefined }))).status).toBe(404);
		const plain = await handleEmails(
			env() as never,
			new Request('https://hub.example.test/api/emails', { method: 'POST', body: '{}' }),
			NOW
		);
		expect(plain.status).toBe(415);
		expect(await listSends(db as unknown as D1Database)).toHaveLength(0);
	});
});
