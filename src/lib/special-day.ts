// What kind of day This Sunday is showing: an ordinary Sunday, or a special service (a concert,
// a wedding) that may fall on another day of the week. The page names the day and says plainly
// when it is not Sunday's worship, so nobody mistakes a Saturday concert for Sunday's team.

/** "7:00 pm", "7pm", "19:30" inside a special service's note. */
const TIME_IN_NOTE = /\b\d{1,2}(:\d{2})?\s*(am|pm)\b|\b\d{1,2}:\d{2}\b/i;

export interface DayKind {
	/** Every row that day is a special service. */
	special: boolean;
	/** The date is not a Sunday. */
	notSunday: boolean;
	/** "Saturday". */
	weekday: string;
	/** The page heading: "This Sunday's team", "Saturday's team". */
	title: string;
}

export function dayKind(date: string | null, rows: { special: boolean }[]): DayKind {
	if (!date) return { special: false, notSunday: false, weekday: '', title: "This Sunday's team" };
	const d = new Date(date.slice(0, 10) + 'T00:00:00Z');
	const weekday = d.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
	const notSunday = d.getUTCDay() !== 0;
	return {
		special: rows.length > 0 && rows.every((r) => r.special),
		notSunday,
		weekday,
		title: notSunday ? `${weekday}'s team` : "This Sunday's team"
	};
}

/** A special service's note already carries its time ("Concert, 7:00 pm"). */
export function noteHasTime(note: string): boolean {
	return TIME_IN_NOTE.test(note);
}
