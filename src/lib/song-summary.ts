// The monthly song line for the leaders (README "Hub integrations"). Pure: dates and words only.
// Counts only: never a lyric, a title, a CCLI number or an amount of money.

export interface SongMonthCounts {
	songs: number;
	uses: number;
	services: number;
	streamed: number;
	recorded: number;
	firstTime: number;
}

/** The church's date as YYYY-MM-DD, in the given zone. */
export function churchDate(now: Date, timeZone: string): string {
	return new Intl.DateTimeFormat('en-CA', {
		timeZone,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).format(now);
}

/** True on the 1st to 3rd of a month. */
export const inSummaryWindow = (date: string): boolean => {
	const d = Number(date.slice(8, 10));
	return d >= 1 && d <= 3;
};

/** The month before `date` ("2026-01-02" gives "2025-12"). */
export function previousMonth(date: string): string {
	let y = Number(date.slice(0, 4));
	let m = Number(date.slice(5, 7)) - 1;
	if (m < 1) {
		m = 12;
		y -= 1;
	}
	return `${y}-${String(m).padStart(2, '0')}`;
}

const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** "Last month's songs: 14 different songs across 9 services, 11 streamed." or '' for an empty month. */
export function summaryText(c: SongMonthCounts): string {
	if (c.uses < 1) return '';
	const bits = [
		`${n(c.songs, 'different song', 'different songs')} across ${n(c.services, 'service', 'services')}`
	];
	if (c.streamed) bits.push(`${c.streamed} streamed`);
	if (c.recorded) bits.push(`${c.recorded} recorded`);
	if (c.firstTime) bits.push(`${n(c.firstTime, 'new to the log', 'new to the log')}`);
	return `Last month's songs: ${bits.join(', ')}. Worth a look at the usage report while it is fresh.`;
}
