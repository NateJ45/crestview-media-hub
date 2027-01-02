// Words, stems, symptoms and the FTS match string. Pure, shared by the server and the browser.
import { editDistance, fold, queryWords, words } from './rank.js';

export { editDistance, fold, queryWords };

/** Words that say nothing on their own. "no", "not" and "cant" are kept: they are symptoms. */
const STOP = new Set(
	(
		'a an the is are am was be been being it its i im we our my me you your he she they them ' +
		'of in on at to for from with and or but so if do does did how what when where which who ' +
		'why can could should would will there here this that these those any some just very ' +
		'getting got get has have had making make into about out up'
	).split(' ')
);

/** The query's words that carry meaning; all of them when none does. */
export function contentWords(query: string): string[] {
	const all = queryWords(query.slice(0, 200).replace(/['’]/g, '')).slice(0, 12);
	const kept = all.filter((w) => !STOP.has(w));
	return kept.length ? kept : all;
}

/** A light English stemmer, only for grouping misses and marking hit words. */
export function stem(word: string): string {
	let w = word;
	if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}y`;
	if (w.length > 5 && w.endsWith('ing')) w = w.slice(0, -3);
	else if (w.length > 4 && w.endsWith('ed')) w = w.slice(0, -2);
	else if (w.length > 4 && /(ches|shes|xes|sses)$/.test(w)) w = w.slice(0, -2);
	else if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) w = w.slice(0, -1);
	// running -> run
	if (w.length > 3 && w[w.length - 1] === w[w.length - 2] && !/[lsz]$/.test(w)) w = w.slice(0, -1);
	return w;
}

/** The form misses are grouped by: stemmed content words, sorted. */
export function normalise(query: string): string {
	return [...new Set(contentWords(query).map(stem))].sort().join(' ');
}

/** What people say when something is broken. Each adds words to look for on the help cards. */
const SYMPTOMS: { match: RegExp; add: string[] }[] = [
	{
		match: /\bno (sound|audio)\b|\bnothing (is )?(coming )?(out|through)\b/,
		add: ['sound', 'silent']
	},
	{
		match: /\b(can ?t|cannot|can not) hear\b|\bnot hearing\b|\bsilent\b/,
		add: ['hear', 'silent', 'sound']
	},
	{
		match:
			/\b(screen|projector|slides?|tv|display)s?\b.*\b(black|blank|dark|off|nothing)\b|\bblack screen\b|\bno picture\b/,
		add: ['screen', 'blank', 'black']
	},
	{
		match: /\bfrozen\b|\bfreez(e|es|ing)\b|\bstuck\b|\bnot responding\b/,
		add: ['frozen', 'stuck']
	},
	{
		match: /\bbuzz(ing)?\b|\bhumm?(ing)?\b|\bhiss(ing)?\b|\bcrackl\w*/,
		add: ['buzz', 'hum', 'noise']
	},
	{ match: /\becho(es|ing)?\b/, add: ['echo'] },
	{
		match: /\bfeed ?back\b|\bsqueal\w*|\bhowl\w*|\bscreech\w*|\bwhistl\w*/,
		add: ['feedback', 'squeal']
	},
	{ match: /\b(horrible|loud|awful|bad) noise\b|\bnoise\b/, add: ['noise', 'feedback', 'buzz'] },
	{
		match: /\b(not|isn ?t|stopped) working\b|\bbroken\b|\bwon ?t (turn on|start|connect)\b/,
		add: ['broken']
	},
	{
		match:
			/\b(stream|broadcast|livestream)\b.*\b(stopped|down|dropped|offline|lagging|buffering)\b/,
		add: ['stream', 'stopped']
	}
];

/** Is this somebody with something going wrong? The extra words to search help with, or null. */
export function symptomIn(query: string): string[] | null {
	const q = fold(query).replace(/['’]/g, ' ').replace(/\s+/g, ' ');
	const add = SYMPTOMS.filter((s) => s.match.test(q)).flatMap((s) => s.add);
	return add.length ? [...new Set(add)] : null;
}

/** Words that say the trouble is with the people watching from home, not in the room. */
const STREAM_WORDS =
	/\b(stream\w*|live ?stream\w*|online|at home|watch(ing|ers?)?|viewers?|broadcast\w*|youtube)\b/;
export const saysStream = (query: string): boolean => STREAM_WORDS.test(fold(query));

export interface SynonymGroup {
	/** Each entry is one word or phrase. */
	words: string[];
	room: string;
	job: string;
}

export const splitWords = (list: string) =>
	list
		.split(',')
		.map((w) => w.trim())
		.filter(Boolean);

/** One thing the query asks for: any of its alternatives will do. */
export interface Slot {
	/** The word (or phrase) the person typed. */
	typed: string;
	alts: { term: string; from: 'typed' | 'synonym' | 'typo'; room: string; job: string }[];
}

const phrase = (s: string) => queryWords(s).join(' ');

/** Group the query words into slots, expanding aliases (two and three word ones too). */
export function slotsFor(query: string, groups: SynonymGroup[]): Slot[] {
	const tokens = contentWords(query);
	const index = new Map<string, SynonymGroup[]>();
	for (const g of groups)
		for (const w of g.words) {
			const key = phrase(w);
			if (key) index.set(key, [...(index.get(key) ?? []), g]);
		}
	const slots: Slot[] = [];
	for (let i = 0; i < tokens.length;) {
		let take = 1;
		for (let n = 3; n > 1; n--) {
			if (i + n <= tokens.length && index.has(tokens.slice(i, i + n).join(' '))) {
				take = n;
				break;
			}
		}
		const typed = tokens.slice(i, i + take).join(' ');
		const slot: Slot = { typed, alts: [{ term: typed, from: 'typed', room: '', job: '' }] };
		for (const g of index.get(typed) ?? index.get(stem(typed)) ?? [])
			for (const w of g.words) {
				const term = phrase(w);
				if (term && !slot.alts.some((a) => a.term === term))
					slot.alts.push({ term, from: 'synonym', room: g.room, job: g.job });
			}
		slots.push(slot);
		i += take;
	}
	return slots;
}

const quote = (s: string) => `"${s.replace(/"/g, '')}"`;

/** One slot as an FTS5 expression. Typed words also match as the start of a longer word. */
function slotMatch(s: Slot, alone: boolean): string {
	const parts = s.alts.flatMap((a) =>
		// Two letters start too many words ("no" would find "November") unless they are all
		// there is to go on.
		(a.from === 'typed' && (a.term.length >= 3 || (alone && a.term.length === 2))) ||
		a.term.length >= 4
			? [quote(a.term), `${quote(a.term)} *`]
			: [quote(a.term)]
	);
	return `(${parts.join(' OR ')})`;
}

export function matchFor(slots: Slot[], join: 'AND' | 'OR' = 'AND'): string {
	return slots.map((s) => slotMatch(s, slots.length === 1)).join(` ${join} `);
}

const SNIPPET = 180;

/** Is this word of the text one the query asked for? */
export function isHit(word: string, terms: Set<string>): boolean {
	if (terms.has(word) || terms.has(stem(word))) return true;
	for (const t of terms) {
		if (t.length >= 3 && (word.startsWith(t) || (t.length >= 5 && stem(word) === stem(t))))
			return true;
	}
	return false;
}

export interface Marked {
	text: string;
	/** [start, end) offsets into `text`. */
	marks: [number, number][];
}

/**
 * The part of `body` around the first hit word, cut at the sentence where it can be, with the
 * hit words' offsets. The page splits the string: nothing here is ever HTML.
 */
export function snippet(body: string, terms: Set<string>, max = SNIPPET): Marked {
	const text = body.replace(/\s+/g, ' ').trim();
	const ws = words(text);
	const hit = ws.findIndex((w) => isHit(w.norm, terms));
	let start = 0;
	if (hit > 0 && ws[hit].end > max - 30) {
		const before = text.slice(0, ws[hit].start);
		const sentence = Math.max(before.lastIndexOf('. '), before.lastIndexOf('! '));
		start = sentence >= 0 && ws[hit].start - sentence < max / 2 ? sentence + 2 : ws[hit].start - 40;
		const sp = text.indexOf(' ', Math.max(0, start - 1));
		if (start > 0 && sp >= 0 && sp < ws[hit].start) start = sp + 1;
		start = Math.max(0, start);
	}
	let end = Math.min(text.length, start + max);
	if (end < text.length) {
		const sp = text.lastIndexOf(' ', end);
		if (sp > start + max / 2) end = sp;
	}
	const lead = start > 0 ? '…' : '';
	const out = lead + text.slice(start, end) + (end < text.length ? '…' : '');
	const marks: [number, number][] = [];
	for (const w of ws) {
		if (w.start >= start && w.end <= end && isHit(w.norm, terms))
			marks.push([w.start - start + lead.length, w.end - start + lead.length]);
	}
	return { text: out, marks };
}

/** Mark the hit words of a whole short string (a title). */
export function markAll(text: string, terms: Set<string>): [number, number][] {
	return words(text)
		.filter((w) => isHit(w.norm, terms))
		.map((w) => [w.start, w.end]);
}
