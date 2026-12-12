import { describe, expect, it } from 'vitest';
import { linkCalendar, linkEvent } from './calendar-links';

const origin = 'https://hub.example';
const event = (uid: string, start: string, extra: string[] = []) =>
	[
		'BEGIN:VEVENT',
		`UID:${uid}@crestview-media-hub`,
		`DTSTART${start}`,
		'SUMMARY:Crestview: Sound',
		...extra,
		'END:VEVENT'
	].join('\r\n');
const timed = ';TZID=America/New_York:20270307T084500';

describe('calendar links', () => {
	it.each([
		['2027-03-07-sound-traditional', '/my/this-sunday?date=2027-03-07'],
		['shoot-abc', '/my/shoots'],
		['event-abc', '/my/events'],
		['meeting-huddle', '/my/for-you?item=meeting%3Ahuddle'],
		['first-abc', '/my/first-sunday'],
		['band-rehearsal-x', '/worship-team/band']
	])('%s leads to %s, with one line saying what is there', (uid, path) => {
		const out = linkEvent(event(uid, timed), { origin });
		expect(out).toContain(`\r\nURL:${origin}${path}\r\n`);
		expect(out).toMatch(/\r\nDESCRIPTION:[^\r\n]+: https:\/\/hub\.example/);
		expect(out).not.toContain('VALARM');
		expect(out.endsWith('END:VEVENT')).toBe(true);
	});

	it('keeps a description of its own above the link', () => {
		const out = linkEvent(event('meeting-a', timed, ['DESCRIPTION:Bring a chair']), { origin });
		expect(out.match(/DESCRIPTION:/g)).toHaveLength(1);
		expect(out).toContain('DESCRIPTION:Bring a chair\\nSay if you can come');
	});

	it('reminds at 7pm the evening before, only when asked', () => {
		const at = (start: string) => linkEvent(event('shoot-a', start), { origin, remind: true });
		expect(at(timed)).toContain('TRIGGER:-PT13H45M');
		expect(at(';VALUE=DATE:20270307')).toContain('TRIGGER:-PT5H\r\n');
		expect(at(timed)).toContain('BEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:Crestview: Sound');
	});

	it('leaves the entry alone without the hub address, and folds what it adds to a file', () => {
		expect(linkEvent(event('a', timed), { origin: '' })).toBe(event('a', timed));
		const file = linkCalendar(
			`BEGIN:VCALENDAR\r\n${event('2027-03-07-x', timed)}\r\nEND:VCALENDAR`,
			{
				origin: 'https://a-rather-long-hub-address.example.org'
			}
		);
		for (const line of file.split('\r\n'))
			expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
		expect(file.replaceAll('\r\n ', '')).toContain('/my/this-sunday?date=2027-03-07');
	});
});
