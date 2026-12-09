// Band sign-ups on the "Try a Sunday" form (step 6 of the worship band rota): the choices, who
// hears about one, which board lists it, and who may read it. Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { BAND_JOBS, isBandJob } from '#lib/band-jobs.js';
import { can } from '#lib/capabilities.js';
import { adminPagesFor } from '#lib/admin-nav.js';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	bandEnquiries,
	enquiryIsBand,
	enquiryTeams,
	pickJobs,
	saveEnquiry,
	validateEnquiry,
	type EnquiryJob
} from './enquiries';
import { enquiriesFor } from './creative-desk';
import { enquiryMail, enquiryRecipients } from './hub-mail';

const NOW = new Date('2026-12-06T15:00:00Z');

describe('band choices on the form', () => {
	it('are known jobs, and "Not sure yet" still stands alone', () => {
		expect(BAND_JOBS.every((j) => isBandJob(j))).toBe(true);
		expect(pickJobs(['drums', 'vocals', 'nonsense'])).toEqual(['vocals', 'drums']);
		expect(pickJobs(['any', 'keys'])).toEqual(['keys']);
		expect(pickJobs(['any'])).toEqual(['any']);
	});

	it('are stored and read back', () => {
		const v = validateEnquiry({
			name: 'Riley',
			contact: 'riley@example.org',
			job: '',
			jobs: ['guitar', 'sound']
		});
		expect(v.ok && v.value.jobs).toEqual(['sound', 'guitar']);
	});
});

describe('which board lists a band enquiry', () => {
	const rows: { job: EnquiryJob; jobs: EnquiryJob[] }[] = [
		{ job: 'vocals', jobs: ['vocals'] },
		{ job: 'sound', jobs: ['sound'] },
		{ job: 'photo', jobs: ['photo'] },
		{ job: 'any', jobs: ['any'] },
		{ job: 'sound', jobs: ['sound', 'drums'] }
	];

	it('a band-only sign-up is on neither the AV nor the Creative desk', () => {
		expect(enquiryTeams(rows[0])).toEqual([]);
		expect(enquiriesFor(rows, 'av')).not.toContain(rows[0]);
		expect(enquiriesFor(rows, 'creative')).not.toContain(rows[0]);
	});

	it('the band board lists band rows only, and a mixed pick is on both', () => {
		expect(bandEnquiries(rows)).toEqual([rows[0], rows[4]]);
		expect(enquiryIsBand(rows[1])).toBe(false);
		expect(enquiriesFor(rows, 'av')).toContain(rows[4]);
		expect(enquiriesFor(rows, 'av')).not.toContain(rows[2]);
	});
});

describe('who hears about a band sign-up', () => {
	let db: ReturnType<typeof memoryD1>;
	beforeEach(() => {
		db = memoryD1();
		const person = db.raw.prepare(
			`INSERT INTO people (rota, email, status, sort) VALUES (?, ?, 'On rota', ?)`
		);
		person.run('Pat', 'pat@example.org', 1);
		person.run('Wren', 'wren@example.org', 2);
		db.raw
			.prepare(`INSERT INTO meta (key, value) VALUES ('setup', ?)`)
			.run(JSON.stringify({ services: [], swapDate: null, coordinators: 'Pat', specials: [] }));
		const member = db.raw.prepare(
			`INSERT INTO team_members (subject, kind, team, level, granted_by, granted_at, revoked_at)
			 VALUES (?, ?, 'worship', ?, 'test', '2026-12-01', ?)`
		);
		member.run('wren', 'rota', 'lead', null);
		member.run('lead@example.org', 'email', 'lead', null);
		member.run('gone@example.org', 'email', 'lead', '2026-12-02');
		member.run('band@example.org', 'email', 'member', null);
	});
	const enquiry = async (jobs: EnquiryJob[], contact = 'sam@example.org') =>
		(await saveEnquiry(db, { name: 'Sam', contact, job: jobs[0], jobs }, 'h1', NOW)).saved!;

	it('goes to the worship leads and admins, not the AV coordinators', async () => {
		const to = await enquiryRecipients(
			db,
			await enquiry(['vocals']),
			'admin@example.org, Lead@example.org'
		);
		expect(to.sort()).toEqual(['admin@example.org', 'lead@example.org', 'wren@example.org']);
		expect(to).not.toContain('pat@example.org');
	});

	it('an AV job still goes only to the AV coordinators', async () => {
		const to = await enquiryRecipients(
			db,
			await enquiry(['sound'], 'a@example.org'),
			'x@example.org'
		);
		expect(to).toEqual(['pat@example.org']);
	});

	it('the email points at the band board and says it is for the band', async () => {
		const mail = enquiryMail(
			await enquiry(['keys'], 'b@example.org'),
			'wren@example.org',
			'https://hub.example'
		);
		expect(mail.text).toContain('/admin/worship/band/enquiries');
		expect(mail.text).not.toContain('/admin/enquiries');
		expect(mail.subject).toContain('Keys');
	});
});

describe('who may read the band sign-ups', () => {
	it('worship leads and admins only', () => {
		expect(can(['worship:lead'], 'band.enquiries')).toBe(true);
		expect(can(['admin'], 'band.enquiries')).toBe(true);
		expect(can(['worship:member'], 'band.enquiries')).toBe(false);
		expect(can(['coordinator'], 'band.enquiries')).toBe(false);
		expect(can(['volunteer'], 'band.enquiries')).toBe(false);
	});

	it('the board page is offered to a worship lead, not a coordinator', () => {
		const lead = adminPagesFor(['guest', 'worship:lead']).map((p) => p.href);
		expect(lead).toContain('/admin/worship/band/enquiries');
		const coordinator = adminPagesFor(['volunteer', 'coordinator']).map((p) => p.href);
		expect(coordinator).not.toContain('/admin/worship/band/enquiries');
	});
});
