// "Pray now": the office the church clock is in, its scene and colour, the season word and one
// quiet line of today's reading. One builder for every place faith shows outside its own pages
// (home's module, the classic home, the #devotions room, the leaders' Today, the booth TV), so the
// look and the words are the same everywhere (DESIGN.md "Faith across the hub"). Pure: the clock
// and the stored texts come in, nothing is read or written here.
import { SEASON_LOOK, SEASON_NAME, yearDay, type Season } from '#lib/church-year.js';
import { CHURCH_TZ } from '#lib/service-status.js';
import { OFFICE_NAME, churchHour, hourWords, officeAt } from './select.js';
import type { OfficeId } from './texts.js';
import type { FaithHome } from './view.js';

export type SeasonLook = (typeof SEASON_LOOK)[Season];

/** The art for an office: its file name, with the Advent variant in Advent (OfficeScene). */
export function sceneKey(office: string, look?: string | null): string | null {
	const base: Record<OfficeId, string> = {
		morning: 'morning',
		noonday: 'noon',
		evening: 'evening',
		compline: 'night'
	};
	const key = base[office as OfficeId];
	if (!key) return null;
	return look === 'advent' ? `${key}-advent` : key;
}

/** The season of a church date, as its word and its look (the accent beside the word). */
export function seasonOf(iso: string): { season: Season; word: string; look: SeasonLook } {
	const season = yearDay(iso).season as Season;
	return { season, word: SEASON_NAME[season], look: SEASON_LOOK[season] };
}

/** The office the church clock is in, with everything a band draws. */
export interface OfficeNow {
	office: OfficeId;
	name: string;
	hours: string;
	season: Season;
	seasonWord: string;
	look: SeasonLook;
	scene: string | null;
	href: string;
}

/** The office and season for a church date and hour (the same table the reader prints). */
export function officeNow(iso: string, hour: number): OfficeNow {
	const office = officeAt(hour);
	const s = seasonOf(iso);
	return {
		office,
		name: OFFICE_NAME[office],
		hours: hourWords(office),
		season: s.season,
		seasonWord: s.word,
		look: s.look,
		scene: sceneKey(office, s.look),
		href: `/my/office?office=${office}`
	};
}

/** The church's date (yyyy-MM-dd) for an instant. */
export function churchDate(now: Date, timeZone = CHURCH_TZ): string {
	return new Intl.DateTimeFormat('en-CA', {
		timeZone,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).format(now);
}

/**
 * Where the office's Close goes: the `?from=` page when the link carried one, else the hub page
 * the person came from in this tab, else home. Only hub paths count, never the office itself
 * (switching office is not "where you came from"), never another site.
 */
export function officeClose(from: string | null, cameFrom: string | null): string {
	const ok = (p: string | null): p is string =>
		!!p &&
		/^\/(my|admin|worship-team|wiki)(\/|\?|#|$)/.test(p) &&
		!/^\/my\/office(\/|\?|#|$)/.test(p);
	return ok(from) ? from : ok(cameFrom) ? cameFrom : '/my';
}

/** `officeNow` for an instant on the church clock. */
export const officeAtNow = (now: Date) => officeNow(churchDate(now), churchHour(now));

export interface PrayNowView extends OfficeNow {
	/** One quiet line of today's reading: M'Cheyne for someone on his plan, else Spurgeon. */
	reading: { words: string; href: string } | null;
}

/**
 * The home module's view. Null unless the person turned the Daily Office on and its texts are
 * on file (`FaithHome.office`): faith off means nothing is drawn, never a nudge to turn it on.
 */
export function prayNowView(f: FaithHome | null | undefined, hour: number): PrayNowView | null {
	if (!f?.office) return null;
	const now = officeNow(f.today, hour);
	return { ...now, reading: readingLine(f, hour) };
}

/** Today's reading as one line: the plan's chapters, or the Spurgeon for the time of day. */
export function readingLine(f: FaithHome, hour: number): PrayNowView['reading'] {
	if (f.plan?.length) {
		return {
			words: `M’Cheyne today: ${f.plan.map((p) => p.ref).join(', ')}`,
			href: '/my/faith#plan'
		};
	}
	const evening = hour >= 16 && f.devotional.evening;
	const d = evening ? f.devotional.evening : (f.devotional.morning ?? f.devotional.evening);
	if (!d) return null;
	const slot = d === f.devotional.evening ? 'evening' : 'morning';
	const word = slot === 'evening' ? 'Evening' : 'Morning';
	return {
		words: `${word} with Spurgeon${d.ref ? `, ${d.ref}` : ''}`,
		href: `/my/faith#${slot}`
	};
}
