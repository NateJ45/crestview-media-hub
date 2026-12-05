// Subsplash on the Watch page (docs/REFERENCE.md "Subsplash feed", docs/SWITCH.md "Subsplash feed"): the
// latest sermons and the next live streams, read from Subsplash by the 5-minute pull and drawn
// by the `sermons` block. Pure rules only: what counts as switched on and what a stored item may
// hold. The fetching and storing are in src/lib/server/subsplash.ts.
//
// Off unless BOTH the Worker secrets are set (subsplashKeysSet) AND the Hub setting
// `subsplashFeed` is on. Off, nothing is fetched and the block draws nothing, so /watch is
// exactly as it was.

/** The Worker secrets (docs/OWNERSHIP.md). Never in D1 or the repo. */
export interface SubsplashEnv {
	SUBSPLASH_CLIENT_ID?: string;
	SUBSPLASH_CLIENT_SECRET?: string;
	SUBSPLASH_WEBHOOK_SECRET?: string;
}

/** A sermon as the hub stores and shows it. */
export interface Sermon {
	id: string;
	title: string;
	/** yyyy-mm-dd, the day Subsplash gives for it. */
	date: string;
	/** An https picture on a Subsplash host, or null (the block draws a panel). */
	thumb: string | null;
	/** The sermon on Subsplash. */
	href: string;
}

/** An upcoming live stream. */
export interface LiveTime {
	id: string;
	title: string;
	/** ISO time it starts (UTC). */
	startsAt: string;
}

/** What /watch gets (LiveData.subsplash). */
export interface SubsplashLive {
	sermons: Sermon[];
	/** The next live stream still to start, if Subsplash lists one. */
	next: LiveTime | null;
}

/** The most sermons stored and the most a block may show. */
export const SERMONS_MAX = 6;
/** The most upcoming live times kept. */
export const LIVE_MAX = 4;
export const TITLE_MAX = 120;

export function subsplashKeysSet(env: SubsplashEnv): boolean {
	return !!env.SUBSPLASH_CLIENT_ID?.trim() && !!env.SUBSPLASH_CLIENT_SECRET?.trim();
}

/** The one question: fetch and show? Both the keys and the Hub setting. */
export function subsplashOn(
	env: SubsplashEnv,
	settings: { subsplashFeed?: boolean } | null | undefined
): boolean {
	return subsplashKeysSet(env) && settings?.subsplashFeed === true;
}

/** Is this an https address on subsplash.com or one of its subdomains (the CSP allows these)? */
export function isSubsplashUrl(value: unknown): value is string {
	if (typeof value !== 'string' || value.length > 2000) return false;
	try {
		const u = new URL(value);
		if (u.protocol !== 'https:' || u.username || u.password || u.port) return false;
		const h = u.hostname.toLowerCase();
		return h === 'subsplash.com' || h.endsWith('.subsplash.com');
	} catch {
		return false;
	}
}

/** Plain words: no control characters, single spaces, cut to `max`. */
export function plainWords(value: unknown, max = TITLE_MAX): string {
	if (typeof value !== 'string') return '';
	// eslint-disable-next-line no-control-regex
	const t = value
		.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
	return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^[A-Za-z0-9_-]{1,80}$/;

/** A sermon from the reader, checked: null when anything needed is missing or unsafe. */
export function cleanSermon(raw: unknown): Sermon | null {
	if (!raw || typeof raw !== 'object') return null;
	const r = raw as Record<string, unknown>;
	const id = typeof r.id === 'string' && ID.test(r.id) ? r.id : null;
	const title = plainWords(r.title);
	const date = typeof r.date === 'string' && ISO_DAY.test(r.date) ? r.date : null;
	if (!id || !title || !date || !isSubsplashUrl(r.href)) return null;
	return { id, title, date, thumb: isSubsplashUrl(r.thumb) ? r.thumb : null, href: r.href };
}

/** A live time from the reader, checked: null when it has no id or no real start. */
export function cleanLiveTime(raw: unknown): LiveTime | null {
	if (!raw || typeof raw !== 'object') return null;
	const r = raw as Record<string, unknown>;
	const id = typeof r.id === 'string' && ID.test(r.id) ? r.id : null;
	const at = typeof r.startsAt === 'string' ? Date.parse(r.startsAt) : NaN;
	if (!id || !Number.isFinite(at)) return null;
	return { id, title: plainWords(r.title) || 'Live stream', startsAt: new Date(at).toISOString() };
}

/** Newest first, no repeats, at most SERMONS_MAX. */
export function cleanSermons(list: unknown): Sermon[] {
	if (!Array.isArray(list)) return [];
	const seen = new Set<string>();
	return list
		.map(cleanSermon)
		.filter((s): s is Sermon => !!s && !seen.has(s.id) && !!seen.add(s.id))
		.sort((a, b) => b.date.localeCompare(a.date))
		.slice(0, SERMONS_MAX);
}

/** Soonest first, still to start at `now`, no repeats, at most LIVE_MAX. */
export function cleanLiveTimes(list: unknown, now: Date): LiveTime[] {
	if (!Array.isArray(list)) return [];
	const seen = new Set<string>();
	return list
		.map(cleanLiveTime)
		.filter(
			(l): l is LiveTime =>
				!!l && Date.parse(l.startsAt) > now.getTime() && !seen.has(l.id) && !!seen.add(l.id)
		)
		.sort((a, b) => a.startsAt.localeCompare(b.startsAt))
		.slice(0, LIVE_MAX);
}
