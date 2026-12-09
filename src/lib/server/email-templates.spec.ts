// The short emails' editable words: checks, defaults, filled-in words, the builders using
// them (fixed live parts always there), pinned Team news in the Wednesday email,.
// Placeholder names only.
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
import { emailCopyFor, loadEmailPreview } from './email-preview-data';
import { buildFriday, buildWednesday, type PreviewRow } from './email-previews';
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

const ENV = { LINK_SECRET: 'test-link-secret-not-real', PUBLIC_ORIGIN: 'https://hub.example.test' };

describe('with the fixture rota', () => {
	let db: ReturnType<typeof memoryD1>;
	beforeEach(async () => {
		db = memoryD1();
		await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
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
});
