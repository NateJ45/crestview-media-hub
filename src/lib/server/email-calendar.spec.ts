// Calendar files in the dated emails: the person's own job, time and room in church time, one UID
// per thing, and never a feed address or token in any email.
import { describe, expect, it } from 'vitest';
import { cardCalendar, dayCalendar, openShootCalendar } from './calendar-feed.js';
import { SAMPLE_KINDS, sampleMail } from './email-samples.js';

const NOW = new Date('2027-03-01T12:00:00Z');
const job = {
	role: 'Sound',
	service: 'Traditional',
	time: '9:30',
	arrive: '8:45',
	room: 'Main Sanctuary'
};
const card = { id: '2027-03-07', date: '2027-03-07', note: '', special: false, jobs: [job] };
const uids = (ics: string) => ics.split('\r\n').filter((l) => l.startsWith('UID:'));

const DATED = [
	'friday',
	'wednesday',
	'special',
	'rota-change',
	'team-place',
	'cover-ask',
	'standby',
	'first-sunday',
	'shoot-week',
	'shoot-new',
	'shoot-tomorrow',
	'event-new',
	'event-tomorrow',
	'meeting'
];

describe('calendar files', () => {
	it('carry the job, time and room in church time, with no notes', () => {
		const ics = cardCalendar(card, NOW)!;
		expect(ics).toContain('METHOD:PUBLISH');
		expect(ics).toContain('DTSTART;TZID=America/New_York:20270307T084500');
		expect(ics).toContain('SUMMARY:Crestview: Sound');
		expect(ics).toContain('Main Sanctuary');
		expect(ics).not.toMatch(/DESCRIPTION|ATTENDEE|ORGANIZER/);
	});

	it('keep one UID when the time or the list of jobs changes', () => {
		const other = { ...job, role: 'Camera' };
		const before = uids(cardCalendar(card, NOW)!);
		const after = uids(cardCalendar({ ...card, jobs: [other, { ...job, arrive: '8:30' }] }, NOW)!);
		expect(after).toContain(before[0]);
	});

	it('mark an ask as tentative, and settle it with the same UID', () => {
		const asked = cardCalendar(card, NOW, true)!;
		expect(asked).toContain('STATUS:TENTATIVE');
		expect(uids(asked)).toEqual(uids(cardCalendar(card, NOW)!));
	});

	it('give a day entry and an open shoot only their own words', () => {
		expect(dayCalendar('2027-03-07', 'standby', 'On standby', NOW)).toContain(
			'DTEND;VALUE=DATE:20270308'
		);
		const shoot = {
			id: 's1',
			date: '2027-03-11',
			start: '18:30',
			endTime: '',
			place: 'Hall',
			title: 'Youth night',
			brief: 'Ask Pat for the key',
			claims: [{ person: 'Jordan', job: 'photo' }]
		} as unknown as Parameters<typeof openShootCalendar>[0];
		const ics = openShootCalendar(shoot, NOW)!;
		expect(ics).not.toMatch(/Pat|Jordan|DESCRIPTION/);
	});

	it('go with every dated sample and no other', () => {
		for (const kind of SAMPLE_KINDS) {
			const mail = sampleMail(kind, 'sam@example.org', 'https://example.org', NOW);
			expect(!!mail.attachments?.length, kind).toBe(DATED.includes(kind));
		}
	});

	it('never put a feed address or token in an email', () => {
		for (const kind of SAMPLE_KINDS) {
			const m = sampleMail(kind, 'sam@example.org', 'https://example.org', NOW);
			expect(`${m.html}${m.text}`, kind).not.toMatch(/\/cal\/|webcal:/);
		}
	});

	it('offer the calendar page in the welcome and monthly emails', () => {
		for (const kind of ['welcome', 'monthly'] as const) {
			const m = sampleMail(kind, 'sam@example.org', 'https://example.org', NOW);
			expect(m.html).toContain('Subscribe to your Sundays');
			expect(m.html).toContain('https://example.org/my/calendar');
		}
	});
});
