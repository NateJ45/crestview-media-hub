// Meetings over the real migrations and the fixture rota: what is checked before saving, who
// they are for, the calendar files, and that the coordinator pages need 'meetings.edit'.
// Placeholder names and rooms only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import fixture from '../../../fixtures/snapshot.json';
import { can } from '#lib/capabilities.js';
import { checkMeeting, clockWords, type MeetingInput } from '#lib/meetings.js';
import type { Snapshot } from '#lib/rota-types.js';
import { buildFeed, meetingCalendar } from './calendar-feed';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { publish, saveDraft } from './documents';
import { requireCan } from './guards';
import {
	answerMeeting,
	createMeeting,
	liveMeetings,
	meetingsFor,
	personalReader,
	rsvpCounts
} from './meetings';

const TODAY = '2026-11-21';
let db: ReturnType<typeof memoryD1>;
beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
});

const good: MeetingInput = {
	title: 'Camera practice',
	body: '',
	date: '2026-11-28',
	start: '10:00',
	end: '11:30',
	place: 'Room 1',
	audience: 'all'
};

async function post(title: string, audience = 'all') {
	const made = await createMeeting(db, title, 'Sam');
	if (!made.ok) throw new Error(made.problem);
	await saveDraft(
		db,
		made.doc.id,
		{ title, body: 'Bring [the sheet](https://example.org).', meta: { ...good, audience } },
		'Sam'
	);
	await publish(db, made.doc.id, 'Sam');
	return made.doc.slug;
}

describe('checking a meeting', () => {
	it('names the field that is wrong', () => {
		expect(checkMeeting(good)).toBeNull();
		expect(checkMeeting({ ...good, title: ' ' })?.field).toBe('title');
		expect(checkMeeting({ ...good, date: '' })?.field).toBe('date');
		expect(checkMeeting({ ...good, start: '25:00' })?.field).toBe('start');
		expect(checkMeeting({ ...good, end: '09:00' })?.field).toBe('end');
		expect(checkMeeting({ ...good, audience: 'nobody' })?.field).toBe('audience');
		expect(clockWords('00:05')).toBe('12:05 am');
		expect(clockWords('18:30')).toBe('6:30 pm');
	});

	it('is posted by coordinators and admins only', () => {
		expect(can(['coordinator'], 'meetings.edit')).toBe(true);
		for (const r of ['volunteer', 'editor', 'viewer', 'worshipLead'] as const) {
			expect(can([r], 'meetings.edit'), r).toBe(false);
			const locals = {
				role: r,
				roles: [r],
				rota: 'Pat',
				user: { id: 'u' }
			} as unknown as App.Locals;
			let thrown: unknown;
			try {
				requireCan(locals, 'meetings.edit', new URL('https://hub.example.test/admin/meetings'));
			} catch (e) {
				thrown = e;
			}
			expect(isHttpError(thrown) || isRedirect(thrown), r).toBe(true);
		}
	});
});

describe('who sees one', () => {
	it("goes by the person's own jobs, even for a coordinator", async () => {
		await post('For everyone');
		await post('For the band', 'worship');
		const titles = async (rota: string, roles: Parameters<typeof personalReader>[2]) =>
			(await meetingsFor(db, await personalReader(db, rota, roles, TODAY), TODAY))
				.map((m) => m.title)
				.sort();
		expect(await titles('Pat', ['coordinator'])).toEqual(['For everyone']);
		expect(await titles('Pat', ['volunteer', 'worship'])).toEqual(['For everyone', 'For the band']);
	});
});

describe('calendar files', () => {
	it('makes one meeting a download with its times and plain note', async () => {
		await post('Camera practice');
		const ics = meetingCalendar((await liveMeetings(db))[0]);
		expect(ics).toContain('SUMMARY:Crestview Media: Camera practice');
		expect(ics).toContain('DTSTART;TZID=America/New_York:20261128T100000');
		expect(ics).toContain('DTEND;TZID=America/New_York:20261128T113000');
		expect(ics).toContain('LOCATION:Room 1');
		expect(ics).toContain('DESCRIPTION:Bring the sheet.');
	});

	it("puts a person's meetings in their feed, and drops one they can't make", async () => {
		const slug = await post('Camera practice');
		const feed = () => buildFeed(db, 'Pat', TODAY);
		expect(await feed()).toContain(`UID:meeting-${slug}@`);
		const who = { key: 'Pat', rota: 'Pat', roles: ['volunteer' as const] };
		await answerMeeting(db, who, slug, 'no', TODAY);
		expect(await feed()).not.toContain(`UID:meeting-${slug}@`);
		await answerMeeting(db, who, slug, 'yes', TODAY);
		expect(await feed()).toContain(`UID:meeting-${slug}@`);
		expect((await rsvpCounts(db)).get(slug)).toEqual({ yes: ['Pat'], no: [] });
	});
});
