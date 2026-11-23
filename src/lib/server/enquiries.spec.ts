// The sign-up form's storage over the real migrations (node:sqlite). Placeholder people only.
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	ENQUIRY_JOB_WORDS,
	PER_DAY,
	PER_SENDER_PER_HOUR,
	addEnquiry,
	contactKind,
	countNewEnquiries,
	hashSender,
	listEnquiries,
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
			value: { name: 'Sam Placeholder', contact: '555 010 0199', job: 'any' }
		});
		expect(contactKind('pat@example.com')).toBe('email');
		expect(contactKind('(555) 010-0199')).toBe('phone');
	});

	it('says what is wrong in plain words', () => {
		const r = validateEnquiry({ name: '', contact: 'call me', job: 'drums' });
		expect(r.ok).toBe(false);
		if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(['contact', 'job', 'name']);
		expect(contactKind('12345')).toBeNull();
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
