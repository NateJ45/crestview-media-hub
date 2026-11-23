// Date words for the Rota health cards (yyyy-MM-dd calendar dates, read as UTC).
const day = new Intl.DateTimeFormat('en-US', {
	weekday: 'short',
	month: 'short',
	day: 'numeric',
	timeZone: 'UTC'
});
const longYear = new Intl.DateTimeFormat('en-US', {
	month: 'long',
	day: 'numeric',
	year: 'numeric',
	timeZone: 'UTC'
});
const at = (iso: string) => new Date(`${iso}T00:00:00Z`);
const isDay = (iso: string) => /^\d{4}-\d{2}-\d{2}$/.test(iso);

/** "Sun, Nov 29". */
export const fmtDay = (iso: string) => (isDay(iso) ? day.format(at(iso)) : iso);
/** "November 29, 2026". */
export const dayWordsYear = (iso: string) => (isDay(iso) ? longYear.format(at(iso)) : iso);
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
