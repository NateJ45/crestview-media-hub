// "Change this service": one date, or that date and every later one (docs/REFERENCE.md "Changing a
// service"). What the panel shows before anything is saved, and the words for it. Pure.

/** One date of the preview. */
export interface ChangeDate {
	/** The Schedule row. */
	id: string;
	date: string;
	/** A special service's own words ("Prayer evening, 7:00 pm"); '' for an ordinary Sunday. */
	label: string;
	/** What changes on it, in words; empty when everything stays. */
	changes: string[];
	/** What it keeps because someone set it for that date. */
	keeps: string[];
	/** People who stay although the number asked for is lower. */
	stays: string[];
}

export interface ChangePreview {
	/** The change in words, one a line. */
	words: string[];
	dates: ChangeDate[];
	/** Anything else a leader should know first. */
	notes: string[];
	/** Sent back with the save, so a preview that is out of date saves nothing. */
	stamp: string;
}

/** A clock time for a service's name: "19:00" or "7pm" as "7:00 pm"; '' when it is no time. */
export function clockWords(value: string): string {
	const m = /^(\d{1,2})(?::([0-5]\d))?\s*(am|pm)?$/i.exec(value.trim());
	if (!m) return '';
	let h = Number(m[1]);
	const ap = m[3]?.toLowerCase();
	if (h > 23 || (ap && (h < 1 || h > 12))) return '';
	if (ap) h = (h % 12) + (ap === 'pm' ? 12 : 0);
	return `${h % 12 || 12}:${m[2] ?? '00'} ${h < 12 ? 'am' : 'pm'}`;
}

/** The same as a time field's value, "19:00"; '' when it is no time. */
export function clockValue(words: string): string {
	const m = /^(\d{1,2}):(\d{2}) (am|pm)$/.exec(clockWords(words));
	if (!m) return '';
	const h = (Number(m[1]) % 12) + (m[3] === 'pm' ? 12 : 0);
	return `${String(h).padStart(2, '0')}:${m[2]}`;
}

/** A special service's name and its time: "Prayer evening, 7:00 pm". */
export function splitNote(note: string): { name: string; time: string } {
	const at = note.lastIndexOf(',');
	const time = at < 0 ? '' : note.slice(at + 1).trim();
	return time && clockWords(time)
		? { name: note.slice(0, at).trim(), time }
		: { name: note.trim(), time: '' };
}

/** A short fingerprint of a preview. */
export function stampOf(value: unknown): string {
	let h = 0x811c9dc5;
	const s = JSON.stringify(value);
	for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
	return `${h.toString(36)}-${s.length.toString(36)}`;
}

/** "12 dates change. 2 keep something set by hand." */
export function previewWords(p: Pick<ChangePreview, 'dates'>): string {
	const changing = p.dates.filter((d) => d.changes.length).length;
	const keeping = p.dates.filter((d) => d.keeps.length).length;
	return [
		changing
			? `${changing} ${changing === 1 ? 'date changes' : 'dates change'}.`
			: 'Nothing would change.',
		...(keeping ? [`${keeping} ${keeping === 1 ? 'keeps' : 'keep'} something set by hand.`] : [])
	].join(' ');
}
