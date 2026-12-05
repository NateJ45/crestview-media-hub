// What the home card and the faith pages draw: plain views built from the stored texts. Pure types
// and small builders, no bindings. Scripture is always the NIV from API.Bible and only ever from
// the cache the pull keeps; with no cached words a reference shows with "read it in your Bible",
// never another translation.
import type { CrewPrayer } from './select.js';
import { OFFICE_NAME } from './select.js';
import type { OfficeId } from './texts.js';

export interface FaithPrefs {
	/** M'Cheyne's reading plan (opt-in). */
	mcheyne: boolean;
	/** The Heidelberg Catechism's Lord's Day (opt-in second line). */
	heidelberg: boolean;
	/** The Daily Office offered for the time of day (opt-in). */
	office: boolean;
}

export const NO_PREFS: FaithPrefs = { mcheyne: false, heidelberg: false, office: false };

/** A fetched passage as cached: the NIV words, Biblica's notice and API.Bible's usage token. */
export interface Cached {
	text: string;
	credit: string;
	fums: string;
}

/** One reference with its cached words, if any (null = show the reference and the Bible line). */
export interface PassageView {
	ref: string;
	cached: Cached | null;
}

export interface FaithHome {
	/** The church's date, yyyy-MM-dd. */
	today: string;
	/** The church year line ("Second Sunday of Advent"), the season and its collect key. */
	year: { label: string; season: string; feast: string | null; key: string };
	prefs: FaithPrefs;
	/** Spurgeon: the day's Morning and Evening (null when the text is not imported). */
	devotional: { morning: DevotionView | null; evening: DevotionView | null };
	/** The readings named in this Sunday's order of worship (null when no order names any). */
	sunday: { date: string; passages: PassageView[] } | null;
	/** M'Cheyne: today's chapters, only for someone who opted in. */
	plan: PassageView[] | null;
	catechism: {
		n: number;
		q: string;
		a: string;
		proofs: PassageView[];
	} | null;
	heidelberg: { day: number; title: string; qa: { n: number; q: string; a: string }[] } | null;
	creed: { name: string; text: string } | null;
	prayer: CrewPrayer | null;
	/** The office the clock suggests, when it is imported and the person opted in. */
	office: { id: OfficeId; name: string } | null;
	/** The office the church clock is in now (officeAt), for the page's scene, whether or not it is on file. */
	hour: OfficeId;
	/** Which text sets are on file at all: the card says nothing about a missing set. */
	reformation: boolean;
}

export interface DevotionView {
	ref: string;
	text: string;
}

/** True when there is anything at all to draw. */
export function faithHasContent(f: FaithHome | null | undefined): f is FaithHome {
	if (!f) return false;
	return !!(
		f.devotional.morning ||
		f.devotional.evening ||
		f.sunday ||
		f.plan?.length ||
		f.catechism ||
		f.heidelberg ||
		f.creed ||
		f.prayer ||
		f.office
	);
}

export const officeWords = (id: OfficeId) => OFFICE_NAME[id];

/** The first sentence-ish piece of a long text, for a card (never cuts a word). */
export function opening(text: string, max = 220): string {
	const flat = text.replace(/\s+/g, ' ').trim();
	if (flat.length <= max) return flat;
	const cut = flat.slice(0, max);
	const stop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('; '));
	return (
		(stop > max * 0.5 ? cut.slice(0, stop + 1) : cut.slice(0, cut.lastIndexOf(' '))) +
		(stop > max * 0.5 ? '' : '...')
	);
}
