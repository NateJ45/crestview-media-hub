// The sign-up form's storage over the real migrations (node:sqlite). Placeholder people only.
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { contactHref } from '#lib/contact-link.js';
import {
	ENQUIRY_JOB_WORDS,
	PER_DAY,
	PER_SENDER_PER_HOUR,
	addEnquiry,
	contactKind,
	enquiryJobLine,
	pickSunday,
	countNewEnquiries,
	hashSender,
	jobListWords,
	listEnquiries,
	pickJobs,
	QUESTION_MAX,
	setEnquiryStatus,
	validateEnquiry
} from './enquiries';

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

const NOW = new Date('2026-11-21T15:00:00Z');
const sam = { name: 'Sam', contact: 'sam@example.com', job: 'sound' as const };

describe('validateEnquiry', () => {
	it('accepts an email or a phone number and trims the fields', () => {
		const r = validateEnquiry({
			name: '  Sam   Placeholder ',
			contact: ' 555 010 0199 ',
			job: 'any'
		});
		expect(r).toEqual({
			ok: true,
			value: {
				name: 'Sam Placeholder',
				contact: '555 010 0199',
				job: 'any',
				jobs: ['any'],
				sunday: null,
				question: null
			}
		});
		expect(contactKind('pat@example.com')).toBe('email');
		expect(contactKind('(555) 010-0199')).toBe('phone');
	});

	it('says what is wrong in plain words', () => {
		const r = validateEnquiry({ name: '', contact: 'call me', job: 'banjo' });
		expect(r.ok).toBe(false);
		if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(['contact', 'job', 'name']);
		expect(contactKind('12345')).toBeNull();
	});

	it('takes a bare email address only, and links to nothing more than it', () => {
		for (const bad of [
			'pat@example.com?cc=sam@example.org',
			'pat@example.com?bcc=sam%40example.org&body=hi',
			'pat@example.com#x',
			'"pat"@example.com'
		])
			expect(contactKind(bad), bad).toBeNull();
		expect(contactHref('pat@example.com')).toBe('mailto:pat@example.com');
		// An older stored contact still links to the address alone.
		expect(contactHref('pat@example.com?cc=sam%40example.org')).toBe('mailto:pat@example.com');
		expect(contactHref('(555) 010-0199')).toBe('tel:5550100199');
	});
});

describe('addEnquiry', () => {
	it('saves a new enquiry as "new", newest first', async () => {
		expect(await addEnquiry(db, sam, 'h1', NOW)).toBe('saved');
		const later = new Date(NOW.getTime() + 60_000);
		expect(
			await addEnquiry(db, { name: 'Pat', contact: '555 010 0142', job: 'any' }, 'h2', later)
		).toBe('saved');
		const all = await listEnquiries(db);
		expect(all.map((e) => e.name)).toEqual(['Pat', 'Sam']);
		expect(all[1]).toMatchObject({ job: 'sound', status: 'new', handledBy: null });
		expect(await countNewEnquiries(db)).toBe(2);
	});

	it('does not store the same contact twice in a day', async () => {
		await addEnquiry(db, sam, 'h1', NOW);
		expect(await addEnquiry(db, { ...sam, contact: 'SAM@example.com' }, 'h9', NOW)).toBe(
			'duplicate'
		);
		expect(await countNewEnquiries(db)).toBe(1);
	});

	it('limits one sender per hour and lets them back in later', async () => {
		for (let i = 0; i < PER_SENDER_PER_HOUR; i++) {
			expect(await addEnquiry(db, { ...sam, contact: `p${i}@example.com` }, 'h1', NOW)).toBe(
				'saved'
			);
		}
		expect(await addEnquiry(db, { ...sam, contact: 'more@example.com' }, 'h1', NOW)).toBe(
			'limited'
		);
		const twoHours = new Date(NOW.getTime() + 2 * 3_600_000);
		expect(await addEnquiry(db, { ...sam, contact: 'more@example.com' }, 'h1', twoHours)).toBe(
			'saved'
		);
	});

	it('caps the whole form per day', async () => {
		for (let i = 0; i < PER_DAY; i++) {
			await addEnquiry(db, { ...sam, contact: `p${i}@example.com` }, `h${i}`, NOW);
		}
		expect(await addEnquiry(db, { ...sam, contact: 'late@example.com' }, 'fresh', NOW)).toBe(
			'limited'
		);
	});
});

describe('setEnquiryStatus', () => {
	it('records who handled it, and clears that when it goes back to new', async () => {
		await addEnquiry(db, sam, 'h1', NOW);
		const [e] = await listEnquiries(db);
		expect(await setEnquiryStatus(db, e.id, 'contacted', 'Alex', NOW)).toBe(true);
		expect((await listEnquiries(db, { status: 'contacted' }))[0]).toMatchObject({
			handledBy: 'Alex',
			handledAt: NOW.toISOString()
		});
		expect(await countNewEnquiries(db)).toBe(0);
		await setEnquiryStatus(db, e.id, 'new', 'Alex');
		expect((await listEnquiries(db))[0]).toMatchObject({ status: 'new', handledBy: null });
		expect(await setEnquiryStatus(db, 999, 'closed', 'Alex')).toBe(false);
	});
});

describe('hashSender', () => {
	it('is stable, salted and never the address', async () => {
		const a = await hashSender('203.0.113.7', 'salt');
		expect(a).toBe(await hashSender('203.0.113.7', 'salt'));
		expect(a).not.toBe(await hashSender('203.0.113.7', 'other'));
		expect(a).not.toContain('203');
		expect(a).toHaveLength(24);
	});
});

describe('the Creative team choices', () => {
	it('accepts Photos and Video and words them for /admin', () => {
		for (const job of ['photo', 'video'] as const) {
			const r = validateEnquiry({ name: 'Sam', contact: 'sam@example.com', job });
			expect(r).toMatchObject({ ok: true, value: { job } });
		}
		expect(ENQUIRY_JOB_WORDS.photo).toBe('Photos');
		expect(ENQUIRY_JOB_WORDS.video).toBe('Video');
	});

	it('stores and lists a Photos enquiry', async () => {
		await addEnquiry(db, { name: 'Pat', contact: 'pat@example.com', job: 'photo' }, 'h9', NOW);
		expect((await listEnquiries(db))[0]).toMatchObject({ name: 'Pat', job: 'photo' });
	});
});

describe('a picked Sunday', () => {
	it('keeps only a real Sunday from yesterday to 120 days ahead', () => {
		expect(pickSunday('2026-11-29', NOW)).toBe('2026-11-29');
		expect(pickSunday('2026-11-28', NOW)).toBeNull(); // a Saturday
		expect(pickSunday('2026-02-30', NOW)).toBeNull(); // no such day
		expect(pickSunday('2026-11-15', NOW)).toBeNull(); // past
		expect(pickSunday('2027-06-06', NOW)).toBeNull(); // too far
		expect(pickSunday('29/11/2026', NOW)).toBeNull();
		expect(pickSunday(undefined, NOW)).toBeNull();
	});

	it('is checked by validateEnquiry and stored with the enquiry', async () => {
		const ok = validateEnquiry({ ...sam, sunday: '2026-11-29' }, NOW);
		expect(ok.ok && ok.value.sunday).toBe('2026-11-29');
		const bad = validateEnquiry({ ...sam, sunday: 'tomorrow' }, NOW);
		expect(bad.ok && bad.value.sunday).toBeNull();
		await addEnquiry(db, { ...sam, sunday: '2026-11-29' }, 'h1', NOW);
		const [row] = await listEnquiries(db);
		expect(row.sunday).toBe('2026-11-29');
		expect(enquiryJobLine(row)).toBe('Sound, to shadow Sunday, November 29');
		expect(enquiryJobLine({ job: 'any', sunday: null })).toBe(ENQUIRY_JOB_WORDS.any);
	});
});

describe('the optional question', () => {
	it('keeps line breaks, folds spaces and treats an empty box as no question', () => {
		const r = validateEnquiry({ ...sam, question: '  Is   there\r\n\r\n\r\nparking?  ' }, NOW);
		expect(r.ok && r.value.question).toBe('Is there\n\nparking?');
		const empty = validateEnquiry({ ...sam, question: '   \n ' }, NOW);
		expect(empty.ok && empty.value.question).toBeNull();
	});

	it('refuses one over the limit with a calm word', () => {
		const r = validateEnquiry({ ...sam, question: 'a'.repeat(QUESTION_MAX + 1) }, NOW);
		expect(r.ok).toBe(false);
		if (!r.ok) expect(r.errors.question).toMatch(/under 500/);
		expect(validateEnquiry({ ...sam, question: 'a'.repeat(QUESTION_MAX) }, NOW).ok).toBe(true);
	});

	it('is stored with the enquiry and read back for the leaders', async () => {
		await addEnquiry(db, { ...sam, question: 'Placeholder question?' }, 'h1', NOW);
		await addEnquiry(db, { ...sam, contact: 'pat@example.com' }, 'h2', NOW);
		const rows = await listEnquiries(db);
		expect(rows.map((e) => e.question).sort()).toEqual(['Placeholder question?', null]);
	});
});

describe('several jobs', () => {
	it('keeps known jobs once, in form order, with "Not sure yet" only on its own', () => {
		expect(pickJobs(['cam', 'sound', 'cam', 'banjo'])).toEqual(['sound', 'cam']);
		expect(pickJobs(['any', 'video'])).toEqual(['video']);
		expect(pickJobs(['any'])).toEqual(['any']);
		expect(pickJobs([])).toEqual([]);
		expect(jobListWords(['sound', 'cam', 'photo'])).toBe('Sound, Camera and Photos');
	});

	it('validates the ticked list and makes the first the main job', () => {
		const r = validateEnquiry({ ...sam, job: '', jobs: ['video', 'pp'] }, NOW);
		expect(r.ok && r.value).toMatchObject({ job: 'pp', jobs: ['pp', 'video'] });
		const none = validateEnquiry({ ...sam, job: '', jobs: ['banjo'] }, NOW);
		expect(none.ok).toBe(false);
		if (!none.ok) expect(none.errors.job).toMatch(/at least one/);
	});

	it('stores them all and reads them back; an older row reads as its one job', async () => {
		await addEnquiry(
			db,
			{ ...sam, job: 'pp', jobs: ['pp', 'video'], sunday: '2026-11-29' },
			'h1',
			NOW
		);
		await addEnquiry(db, { ...sam, contact: 'pat@example.com' }, 'h2', NOW);
		const rows = await listEnquiries(db);
		const many = rows.find((e) => e.job === 'pp')!;
		expect(many.jobs).toEqual(['pp', 'video']);
		expect(enquiryJobLine(many)).toBe('ProPresenter and Video, to shadow Sunday, November 29');
		expect(rows.find((e) => e.job === 'sound')!.jobs).toEqual(['sound']);
	});
});
