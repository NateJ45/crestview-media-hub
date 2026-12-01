// Times in words for the editors' History notes, in church time.
import { CHURCH_TZ } from './service-status.js';

/**
 * "1 Dec, 4:03 pm", or "1 Dec 2025, 4:03 pm" when the year is not the current one (church
 * time). Empty string for a date that does not parse.
 */
export function versionStamp(iso: string, now: Date = new Date()): string {
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return '';
	const parts = (date: Date) =>
		Object.fromEntries(
			new Intl.DateTimeFormat('en-US', {
				timeZone: CHURCH_TZ,
				year: 'numeric',
				month: 'short',
				day: 'numeric',
				hour: 'numeric',
				minute: '2-digit',
				hour12: true
			})
				.formatToParts(date)
				.map((p) => [p.type, p.value])
		) as Record<string, string>;
	const p = parts(d);
	const year = p.year !== parts(now).year ? ` ${p.year}` : '';
	return `${p.day} ${p.month}${year}, ${p.hour}:${p.minute} ${p.dayPeriod.toLowerCase()}`;
}
