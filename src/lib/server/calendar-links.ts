// Every calendar entry carries the way back into the hub and one line saying what is there
// (flow audit package 9, round 2 finding 4), and, for someone who switched it on in Settings, a
// reminder the evening before. Done in one place, on the finished VEVENT, so a new kind of entry
// gets both: the kind is read from its UID, the day from its DTSTART.
import { icsText } from '#lib/ics.js';
import { sundayPath } from './hub-paths.js';

const enc = new TextEncoder();

/** One ICS line folded at 75 octets (RFC 5545 3.1). */
export function fold(line: string): string {
	const bytes = enc.encode(line);
	if (bytes.length <= 75) return line;
	const out: string[] = [];
	let cur = '';
	let size = 0;
	for (const ch of line) {
		const n = enc.encode(ch).length;
		if (size + n > (out.length ? 74 : 75)) {
			out.push(cur);
			cur = '';
			size = 0;
		}
		cur += ch;
		size += n;
	}
	out.push(cur);
	return out.join('\r\n ');
}

/** The hour (church time) the reminder goes off, the evening before. */
export const REMIND_HOUR = 19;

/** Where an entry leads and what is there, by its UID. */
function target(uid: string, date: string): { path: string; words: string } {
	const meeting = /^meeting-(.+)@/.exec(uid);
	if (meeting)
		return {
			path: `/my/for-you?item=${encodeURIComponent(`meeting:${meeting[1]}`)}`,
			words: 'Say if you can come'
		};
	if (uid.startsWith('shoot-'))
		return { path: '/my/shoots', words: 'Where to be and the shot list' };
	if (uid.startsWith('event-')) return { path: '/my/events', words: 'Your place and the times' };
	if (uid.startsWith('first-'))
		return { path: '/my/first-sunday', words: 'When to arrive and who to find' };
	if (uid.startsWith('band-'))
		return { path: '/worship-team/band', words: 'Your seat and the set' };
	return { path: sundayPath(date), words: 'Who is on, the order and your checklist' };
}

/** The reminder for a start time, as time before it: 7pm the evening before. */
function alarm(start: string, summary: string): string[] {
	const timed = /T(\d{2})(\d{2})/.exec(start);
	const minutes = (24 - REMIND_HOUR) * 60 + (timed ? Number(timed[1]) * 60 + Number(timed[2]) : 0);
	const m = minutes % 60;
	return [
		'BEGIN:VALARM',
		'ACTION:DISPLAY',
		summary.replace(/^SUMMARY/, 'DESCRIPTION'),
		`TRIGGER:-PT${Math.floor(minutes / 60)}H${m ? `${m}M` : ''}`,
		'END:VALARM'
	];
}

export interface LinkOptions {
	/** The hub's address. Without it the entry is left as it was. */
	origin: string;
	remind?: boolean;
	/** A fixed page and words, for an entry that is not about one person (the public download). */
	to?: { path: string; words: string };
}

/** One unfolded VEVENT (CRLF joined) with its URL, its line of description and its reminder. */
export function linkEvent(vevent: string, o: LinkOptions): string {
	if (!o.origin) return vevent;
	const lines = vevent.split('\r\n');
	const value = (name: string) =>
		lines.find((l) => l.startsWith(`${name}:`) || l.startsWith(`${name};`)) ?? '';
	const start = value('DTSTART');
	const ymd = /:(\d{4})(\d{2})(\d{2})/.exec(start);
	const to = o.to ?? target(value('UID').slice(4), ymd ? `${ymd[1]}-${ymd[2]}-${ymd[3]}` : '');
	const url = `${o.origin}${to.path}`;
	const line = icsText(`${to.words}: ${url}`);
	const had = lines.findIndex((l) => l.startsWith('DESCRIPTION:'));
	const out = [...lines];
	// An entry with words of its own (a meeting's note) keeps them, above the link.
	if (had >= 0) out[had] = `${out[had]}\\n${line}`;
	const extra = [
		...(had >= 0 ? [] : [`DESCRIPTION:${line}`]),
		`URL:${url}`,
		...(o.remind && start ? alarm(start, value('SUMMARY')) : [])
	];
	out.splice(out.lastIndexOf('END:VEVENT'), 0, ...extra);
	return out.join('\r\n');
}

/** A whole calendar file (a download) with every entry linked and its new lines folded. */
export function linkCalendar(ics: string, o: LinkOptions): string {
	return ics.replace(/BEGIN:VEVENT[\s\S]*?END:VEVENT/g, (event) =>
		linkEvent(event.replaceAll('\r\n ', ''), o).split('\r\n').map(fold).join('\r\n')
	);
}
