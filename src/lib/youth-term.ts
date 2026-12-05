// The youth account's end-of-term review, pure parts (docs/REFERENCE.md "Social desk", youth account;
// tested in youth-term.spec.ts). A term is spring (January to April), summer (May to August)
// or fall (September to December). The review is a `documents` row, kind `youth-term`, slug
// the term ("2026-fall"): what went well, what to change, and a count of worries raised (never
// details). The numbers beside it are counted from the youth cards, never stored and never
// about one student: no list of who made what, no ranking, nothing red.

export type Season = 'spring' | 'summer' | 'fall';
const SEASONS: { key: Season; label: string; from: number; to: number }[] = [
	{ key: 'spring', label: 'Spring', from: 1, to: 4 },
	{ key: 'summer', label: 'Summer', from: 5, to: 8 },
	{ key: 'fall', label: 'Fall', from: 9, to: 12 }
];

export const TERM_KIND = 'youth-term';

export interface Term {
	slug: string;
	words: string;
	/** First day, ISO. */
	from: string;
	/** Last day, ISO. */
	to: string;
}

const pad = (n: number) => String(n).padStart(2, '0');
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

export const isTermSlug = (v: unknown): v is string =>
	typeof v === 'string' && /^20\d\d-(spring|summer|fall)$/.test(v);

export function term(slug: string): Term {
	const [y, s] = slug.split('-');
	const season = SEASONS.find((x) => x.key === s)!;
	const year = Number(y);
	return {
		slug,
		words: `${season.label} ${year}`,
		from: `${year}-${pad(season.from)}-01`,
		to: `${year}-${pad(season.to)}-${pad(lastDay(year, season.to))}`
	};
}

/** The term a day (ISO) falls in. */
export function termOf(day: string): Term {
	const year = Number(day.slice(0, 4));
	const month = Number(day.slice(5, 7));
	const season = SEASONS.find((x) => month >= x.from && month <= x.to)!;
	return term(`${year}-${season.key}`);
}

/** The term asked for in the address, else the one `today` is in. */
export const termFrom = (asked: string | null, today: string): Term =>
	isTermSlug(asked) ? term(asked) : termOf(today);

export function shiftTerm(t: Term, by: -1 | 1): Term {
	const [y, s] = t.slug.split('-');
	let i = SEASONS.findIndex((x) => x.key === s) + by;
	let year = Number(y);
	if (i < 0) ((i = 2), (year -= 1));
	if (i > 2) ((i = 0), (year += 1));
	return term(`${year}-${SEASONS[i].key}`);
}

// ---------- the written part ----------

export const TERM_TEXT_MAX = 1000;
export const WORRIES_MAX = 99;

export interface TermWords {
	wentWell: string;
	change: string;
	/** Worries raised this term, a count typed by the account lead (never details), or null. */
	worries: number | null;
}

export const EMPTY_TERM: TermWords = { wentWell: '', change: '', worries: null };

/** Tidy the form, or say which field is wrong. Plain text only. */
export function cleanTermWords(
	raw: Record<string, unknown>
): { ok: true; value: TermWords } | { ok: false; field: keyof TermWords } {
	const text = (v: unknown) =>
		String(v ?? '')
			.replace(/\r\n/g, '\n')
			.trim();
	const wentWell = text(raw.wentWell);
	if (wentWell.length > TERM_TEXT_MAX) return { ok: false, field: 'wentWell' };
	const change = text(raw.change);
	if (change.length > TERM_TEXT_MAX) return { ok: false, field: 'change' };
	const w = text(raw.worries);
	let worries: number | null = null;
	if (w !== '') {
		if (!/^\d{1,2}$/.test(w)) return { ok: false, field: 'worries' };
		worries = Number(w);
	}
	return { ok: true, value: { wentWell, change, worries } };
}

/** Read stored meta back, falling back to empty for anything odd. */
export function termWordsOf(meta: unknown): TermWords {
	const m = (meta ?? {}) as Record<string, unknown>;
	const r = cleanTermWords({
		wentWell: m.wentWell,
		change: m.change,
		worries: m.worries === null || m.worries === undefined ? '' : m.worries
	});
	return r.ok ? r.value : EMPTY_TERM;
}

export const TERM_FIELD_WORDS: Record<keyof TermWords, string> = {
	wentWell: `Keep it under ${TERM_TEXT_MAX} letters.`,
	change: `Keep it under ${TERM_TEXT_MAX} letters.`,
	worries: `A number from 0 to ${WORRIES_MAX}, or leave it blank.`
};
