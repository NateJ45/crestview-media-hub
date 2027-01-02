// How long ago, in the words a person would say, on church days whatever clock the reader's phone is on.
const church = (o: Intl.DateTimeFormatOptions, locale = 'en-US') =>
	new Intl.DateTimeFormat(locale, { ...o, timeZone: 'America/New_York' });
const DAY = church({ year: 'numeric', month: '2-digit', day: '2-digit' }, 'en-CA');
const WEEKDAY = church({ weekday: 'long' });
const DATE = church({ month: 'long', day: 'numeric' });
const TIME = church({ hour: 'numeric', minute: '2-digit' });
/** Church days from `t` to `now`: 0 is today. */
const daysFrom = (t: number, now: number): number =>
	Math.round((Date.parse(DAY.format(now)) - Date.parse(DAY.format(t))) / 86_400_000);

/** How long somebody has waited: "since 9:10 AM today", "since yesterday", "since Sunday", "since December 20, 13 days". */
export function sinceWords(iso: string | null | undefined, now = Date.now()): string {
	const t = iso ? Date.parse(iso) : NaN;
	if (Number.isNaN(t)) return '';
	const days = daysFrom(t, now);
	if (days < 1) return `since ${TIME.format(t)} today`;
	if (days === 1) return 'since yesterday';
	return days < 7 ? `since ${WEEKDAY.format(t)}` : `since ${DATE.format(t)}, ${days} days`;
}

/** When something was done: "today", "yesterday", "on Sunday", "on December 20". */
export function onWords(iso: string | null | undefined, now = Date.now()): string {
	const t = iso ? Date.parse(iso) : NaN;
	if (Number.isNaN(t)) return '';
	const days = daysFrom(t, now);
	if (days < 1) return 'today';
	if (days === 1) return 'yesterday';
	return `on ${days < 7 ? WEEKDAY.format(t) : DATE.format(t)}`;
}
