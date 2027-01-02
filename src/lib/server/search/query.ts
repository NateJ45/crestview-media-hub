// One search of the index for one person. Every SQL read here filters by what they may see
// (viewer.ts `visibleUnit`), so a row above their capabilities is never returned, counted,
// quoted or used to correct a spelling. No free-form SQL: words are reduced to letters and
// digits and quoted before they reach MATCH.
import { CHAT_FILTER_EXISTS, chatFilterBinds } from '../chat-hub.js';
import {
	UNIT_KINDS,
	isUnitKind,
	type AnswerCard,
	type Filters,
	type Hit,
	type HitGroup,
	type QueryResponse,
	type UnitKind,
	type UnitStatus
} from '#lib/search/kinds.js';
import {
	contentWords,
	editDistance,
	isHit,
	markAll,
	matchFor,
	normalise,
	queryWords,
	slotsFor,
	snippet,
	splitWords,
	stem,
	saysStream,
	symptomIn,
	type Slot,
	type SynonymGroup
} from '#lib/search/text.js';
import type { ChatFilters } from '#lib/chat-hub.js';
import { namedKinds, score, WEIGHTS } from './weights.js';
import { visible, visibleUnit, type Scope } from './viewer.js';

interface Row {
	uid: string;
	ref: string;
	seq: number;
	kind: string;
	title: string;
	heading: string;
	body: string;
	keywords: string;
	href: string;
	room: string;
	jobs: string;
	status: string;
	date: string;
	page: number | null;
	note: string;
	bm: number;
}

const COLS = `u.uid, u.ref, u.seq, u.kind, u.title, u.heading, u.body, u.keywords, u.href,
	u.room, u.jobs, u.status, u.date, u.page, u.note`;
const BM = `bm25(search_fts, ${WEIGHTS.columns.map((n) => n.toFixed(1)).join(', ')}) AS bm`;

const FILTERS = `(?6 = '' OR u.kind = ?6) AND (?7 = '' OR u.room = ?7)
	AND (?8 = '' OR EXISTS (SELECT 1 FROM json_each(u.jobs) WHERE value = ?8))
	AND (?9 = '' OR u.status = ?9)`;

const binds = (s: Scope) => [s.caps, s.auds, s.owner, s.today] as const;
const filterBinds = (f: Filters) =>
	[f.kind ?? '', f.room ?? '', f.job ?? '', f.status ?? ''] as const;

async function matching(db: D1Database, scope: Scope, match: string, f: Filters, limit: number) {
	const { results } = await db
		.prepare(
			`SELECT ${COLS}, ${BM} FROM search_fts JOIN search_units u ON u.id = search_fts.rowid
			 WHERE search_fts MATCH ?1 AND ${visibleUnit('u')} AND ${FILTERS}
			 ORDER BY bm LIMIT ${limit}`
		)
		.bind(match, ...binds(scope), ...filterBinds(f))
		.all<Row>();
	return results;
}

async function counts(db: D1Database, scope: Scope, match: string, f: Filters) {
	const { results } = await db
		.prepare(
			`SELECT u.kind AS kind, COUNT(DISTINCT u.ref) AS n
			 FROM search_fts JOIN search_units u ON u.id = search_fts.rowid
			 WHERE search_fts MATCH ?1 AND ${visibleUnit('u')} AND ${FILTERS} GROUP BY u.kind`
		)
		.bind(match, ...binds(scope), ...filterBinds(f))
		.all<{ kind: string; n: number }>();
	return new Map(results.map((r) => [r.kind, r.n]));
}

export async function synonymGroups(db: D1Database): Promise<SynonymGroup[]> {
	const { results } = await db
		.prepare(`SELECT words, room, job FROM search_synonyms WHERE archived_at IS NULL`)
		.all<{ words: string; room: string; job: string }>();
	return results.map((r) => ({ words: splitWords(r.words), room: r.room, job: r.job }));
}

/**
 * The most spelling help one search may cost: unknown words looked at, the longest word that
 * can still be a slip, and candidate words read per word (only those sharing the first letter,
 * or the first two swapped, are read at all).
 */
export const TYPO_LIMITS = { words: 3, longest: 20, candidates: 500 } as const;

/** Add near spellings to slots whose word starts nothing this person can read. */
async function correct(db: D1Database, scope: Scope, slots: Slot[]): Promise<string[]> {
	const fixed: string[] = [];
	const [caps, auds, owner] = binds(scope);
	let looked = 0;
	for (const slot of slots) {
		const w = slot.typed;
		if (w.includes(' ') || w.length < 4 || /\d/.test(w) || slot.alts.length > 1) continue;
		if (w.length > TYPO_LIMITS.longest) continue;
		if (looked++ >= TYPO_LIMITS.words) break;
		const known = await db
			.prepare(
				`SELECT 1 AS x FROM search_vocab v WHERE v.word >= ?1 AND v.word < ?1 || '{' AND ${visible('v')} LIMIT 1`
			)
			.bind(w, caps, auds, owner)
			.first();
		if (known) continue;
		const max = w.length >= 8 ? 2 : 1;
		// Two index ranges: words starting with its first letter, or its first two swapped.
		const { results } = await db
			.prepare(
				`SELECT DISTINCT v.word AS word FROM search_vocab v
				 WHERE ((v.word >= ?6 AND v.word < ?6 || '{') OR (v.word >= ?7 AND v.word < ?7 || '{'))
				   AND length(v.word) BETWEEN ?1 AND ?5 AND ${visible('v')}
				 LIMIT ${TYPO_LIMITS.candidates}`
			)
			.bind(w.length - max, caps, auds, owner, w.length + max, w[0], w[1] + w[0])
			.all<{ word: string }>();
		const near = results
			.map((r) => ({ word: r.word, d: editDistance(w, r.word) }))
			// A slip rarely changes the first letter ("organ" is not a mistyped "Morgan"),
			// though the first two are sometimes swapped.
			.filter(
				(r) => r.d <= max && (r.word[0] === w[0] || (r.word[0] === w[1] && r.word[1] === w[0]))
			)
			.sort((a, b) => a.d - b.d || a.word.localeCompare(b.word))
			.slice(0, 3);
		for (const n of near) slot.alts.push({ term: n.word, from: 'typo', room: '', job: '' });
		if (near.length) fixed.push(near[0].word);
	}
	return fixed;
}

const rowWords = (r: Row) => queryWords(`${r.title} ${r.heading} ${r.body} ${r.keywords}`);

const hasTerm = (words: string[], stems: Set<string>, term: string) =>
	term.split(' ').every((t) => stems.has(stem(t)) || words.some((w) => w.startsWith(t)));

/** How a row matched each slot, or null when only an out-of-scope alias would have. */
function matchedVia(r: Row, slots: Slot[], jobs: string[]) {
	const words = rowWords(r);
	const stems = new Set(words.map(stem));
	let synonym = false;
	let typo = false;
	let found = 0;
	for (const s of slots) {
		const hits = s.alts.filter((a) => hasTerm(words, stems, a.term));
		if (!hits.length) continue;
		const inScope = hits.filter(
			(a) =>
				a.from !== 'synonym' ||
				((!a.job || !jobs.length || jobs.includes(a.job)) &&
					(!a.room || !r.room || r.room === a.room))
		);
		if (!inScope.length) return null;
		found++;
		if (!inScope.some((a) => a.from === 'typed')) {
			if (inScope.some((a) => a.from === 'synonym')) synonym = true;
			else typo = true;
		}
	}
	const via: 'typed' | 'synonym' | 'typo' = typo ? 'typo' : synonym ? 'synonym' : 'typed';
	return { via, found };
}

const parseJobs = (s: string): string[] => {
	try {
		const v = JSON.parse(s);
		return Array.isArray(v) ? v : [];
	} catch {
		return [];
	}
};

function toHit(r: Row, terms: Set<string>, points: number): Hit {
	return {
		uid: r.uid,
		ref: r.ref,
		kind: r.kind as UnitKind,
		title: r.title,
		heading: r.heading,
		href: r.href,
		snippet: snippet(r.body, terms),
		titleMarks: markAll(r.title, terms),
		room: r.room,
		jobs: parseJobs(r.jobs),
		status: r.status as UnitStatus,
		date: r.date,
		page: r.page,
		note: r.note,
		score: Math.round(points * 10) / 10
	};
}

/** Net "yes it helped" for the guides among the rows. */
async function helpfulFor(db: D1Database, rows: Row[]): Promise<Map<string, number>> {
	const slugs = [
		...new Set(rows.filter((r) => r.ref.startsWith('guide:')).map((r) => r.ref.slice(6)))
	];
	if (!slugs.length) return new Map();
	const { results } = await db
		.prepare(
			`SELECT p.slug AS slug, SUM(CASE h.answer WHEN 'yes' THEN h.n ELSE -h.n END) AS net
			 FROM wiki_helpful h JOIN wiki_pages p ON p.id = h.page_id
			 WHERE p.slug IN (SELECT value FROM json_each(?1)) GROUP BY p.slug`
		)
		.bind(JSON.stringify(slugs))
		.all<{ slug: string; net: number }>();
	return new Map(results.map((r) => [`guide:${r.slug}`, r.net]));
}

/** Rows a coordinator pinned to these words (still only those this person may see). */
async function pinnedRows(db: D1Database, scope: Scope, q: string): Promise<Row[]> {
	const norm = normalise(q);
	if (!norm) return [];
	const { results } = await db
		.prepare(
			`SELECT ${COLS}, 0 AS bm FROM search_units u
			 WHERE u.ref IN (SELECT ref FROM search_miss_done WHERE norm = ?1 AND how = 'pin')
			 AND ${visibleUnit('u')} ORDER BY u.seq LIMIT 3`
		)
		.bind(norm, ...binds(scope))
		.all<Row>();
	return results.slice(0, 1);
}

/** Rows by uid, still only those this person may see. */
async function byUid(db: D1Database, scope: Scope, uids: string[]): Promise<Row[]> {
	const { results } = await db
		.prepare(
			`SELECT ${COLS}, 0 AS bm FROM search_units u
			 WHERE u.uid IN (SELECT value FROM json_each(?1)) AND ${visibleUnit('u')}`
		)
		.bind(JSON.stringify(uids), ...binds(scope))
		.all<Row>();
	return results;
}

const ANSWERABLE: readonly UnitKind[] = ['help', 'fix', 'guide', 'checklist', 'lesson', 'document'];

/** The units that follow one inside the same thing. */
export async function followingUnits(
	db: D1Database,
	scope: Scope,
	ref: string,
	seq: number,
	limit = 2
) {
	const { results } = await db
		.prepare(
			`SELECT ${COLS}, 0 AS bm FROM search_units u
			 WHERE u.ref = ?1 AND u.seq > ?6 AND ${visibleUnit('u')} ORDER BY u.seq LIMIT ?7`
		)
		.bind(ref, ...binds(scope), seq, limit)
		.all<Row>();
	return results;
}

const OPEN_WORDS: Partial<Record<UnitKind, string>> = {
	help: 'Open the card',
	checklist: 'Open the checklist',
	lesson: 'Open the lesson',
	document: 'Open the document'
};

async function answerCard(
	db: D1Database,
	scope: Scope,
	row: Row,
	hit: Hit
): Promise<AnswerCard | null> {
	// A help card is worked through from its first thing to try, whichever line matched.
	const card = row.kind === 'help';
	const next = await followingUnits(db, scope, row.ref, card ? 0 : row.seq);
	const text = card ? '' : row.body.slice(0, 600);
	if (!text && !next.length) return null;
	return {
		hit,
		text,
		next: next.map((n) => ({
			heading: n.heading,
			text: n.body.slice(0, 260),
			href: n.href
		})),
		open: {
			label: OPEN_WORDS[hit.kind] ?? 'Open the guide',
			// The card is worked from its top; a section or step opens right at it.
			href: card ? hit.href.replace(/&step=\d+$/, '') : hit.href
		}
	};
}

export interface SearchOptions {
	filters?: Filters;
	/** Rows per group: the palette shows few, the results page many. */
	perGroup?: number;
	explain?: boolean;
	/** The answer card is for the first screen, not for filtered lists. */
	card?: boolean;
	/** Rows close in meaning (uid to similarity), already filtered to what this person sees. */
	meaning?: Map<string, number>;
}

export interface Found extends Omit<QueryResponse, 'structured' | 'ms'> {
	/** Every ranked hit, best first, before grouping (for the AI step). */
	ranked: Hit[];
}

const EMPTY = (q: string): Found => ({
	q,
	groups: [],
	total: 0,
	answer: null,
	corrected: null,
	partial: false,
	symptom: false,
	ranked: []
});

export async function searchUnits(
	db: D1Database,
	scope: Scope,
	query: string,
	opts: SearchOptions = {}
): Promise<Found> {
	const q = query.trim().slice(0, 200);
	const f: Filters = { ...opts.filters };
	if (f.kind && !isUnitKind(f.kind)) f.kind = '';
	if (!contentWords(q).length) return EMPTY(q);

	const slots = slotsFor(q, await synonymGroups(db));
	const fixed = await correct(db, scope, slots);
	const symptom = symptomIn(q);

	const filtered = !!(f.kind || f.room || f.job || f.status);
	const pinnedP = filtered ? Promise.resolve<Row[]>([]) : pinnedRows(db, scope, q);
	pinnedP.catch(() => {});

	let match = matchFor(slots);
	let rows = await matching(db, scope, match, f, 150);
	let partial = false;
	if (!rows.length && slots.length > 1) {
		match = matchFor(slots, 'OR');
		rows = await matching(db, scope, match, f, 150);
		const need = Math.ceil(slots.length / 2);
		rows = rows.filter((r) => (matchedVia(r, slots, parseJobs(r.jobs))?.found ?? 0) >= need);
		partial = rows.length > 0;
	}

	// Something is broken: look for help even when the exact words are not on a card.
	let extra: Row[] = [];
	if (symptom) {
		const wanted = slotsFor(symptom.join(' '), await synonymGroups(db));
		const found = await matching(db, scope, matchFor(wanted, 'OR'), { ...f, kind: '' }, 40);
		extra = found.filter((r) => r.kind === 'help' || r.kind === 'fix');
		if (f.kind) extra = extra.filter((r) => r.kind === f.kind);
	}
	const pinned = await pinnedP;
	const near = filtered ? new Map<string, number>() : (opts.meaning ?? new Map<string, number>());
	const alike = near.size ? await byUid(db, scope, [...near.keys()]) : [];

	const all = new Map<string, Row>();
	for (const r of rows) all.set(r.uid, r);
	const strictSet = new Set(all.keys());
	for (const r of extra) if (!all.has(r.uid)) all.set(r.uid, r);
	for (const r of pinned) if (!all.has(r.uid)) all.set(r.uid, r);
	for (const r of alike) if (!all.has(r.uid)) all.set(r.uid, r);
	const list = [...all.values()];

	const terms = new Set(slots.flatMap((s) => s.alts.flatMap((a) => a.term.split(' '))));
	for (const w of symptom ?? []) terms.add(w);
	const typed = slots.map((s) => s.typed);
	const named = namedKinds(typed.flatMap((t) => t.split(' ')));
	// A relaxed search counts only what it kept, not everything with any one word.
	const [helpful, count] = await Promise.all([
		helpfulFor(db, list),
		rows.length && !partial ? counts(db, scope, match, f) : new Map<string, number>()
	]);
	// Glossary units are short, so bm25 scores them high; they never set the scale for the
	// rest (a full glossary would otherwise squash every guide's relevance together).
	const scale = rows.some((r) => r.kind !== 'term') ? rows.filter((r) => r.kind !== 'term') : rows;
	const best = Math.max(0.000001, ...scale.map((r) => -r.bm));
	const pins = new Set(pinned.map((r) => r.uid));

	const scored: { row: Row; hit: Hit; all: boolean }[] = [];
	for (const row of list) {
		const jobs = parseJobs(row.jobs);
		const via = matchedVia(row, slots, jobs);
		const sim = near.get(row.uid) ?? 0;
		if (!via && !symptom && !pins.has(row.uid) && !sim) continue;
		const titleWords = queryWords(row.title);
		const headingWords = queryWords(row.heading);
		const within = (ws: string[]) => {
			const hits = new Set(ws);
			return typed.every((t) => t.split(' ').every((p) => isHit(p, hits) || hits.has(p)));
		};
		const everyWord = (via?.found ?? 0) >= slots.length;
		const s = score(
			{
				kind: row.kind as UnitKind,
				jobs,
				room: row.room,
				status: row.status as UnitStatus,
				date: row.date
			},
			{
				// A row found only by the symptom words gets a low text score.
				relevance: strictSet.has(row.uid) ? Math.min(1, -row.bm / best) : 0.15,
				titleAll: within(titleWords),
				headingAll: within(headingWords),
				allWords: everyWord,
				via: via?.via ?? 'synonym',
				helpful: helpful.get(row.ref) ?? 0,
				pinned: pins.has(row.uid),
				meaning: sim
			},
			{ ...scope, symptom: !!symptom, stream: saysStream(q), named }
		);
		const hit = toHit(row, terms, s.score);
		if (opts.explain) hit.why = s.why;
		scored.push({ row, hit, all: everyWord });
	}
	scored.sort((a, b) => b.hit.score - a.hit.score || a.row.seq - b.row.seq);

	// At most two units of any one thing.
	const perRef = new Map<string, number>();
	const kept = scored.filter(({ row }) => {
		const n = perRef.get(row.ref) ?? 0;
		perRef.set(row.ref, n + 1);
		// A help card is one answer, however many of its lines match.
		return n < (row.kind === 'help' ? 1 : 2);
	});

	const perGroup = opts.perGroup ?? 4;
	const groups: HitGroup[] = [];
	// One line per card here: its steps are read on the card itself.
	const wrong = symptom
		? kept
				.filter((k) => k.row.kind === 'help' || k.row.kind === 'fix')
				.filter((k, i, all) => all.findIndex((x) => x.row.ref === k.row.ref) === i)
		: [];
	if (wrong.length)
		groups.push({
			kind: 'wrong',
			hits: wrong.slice(0, perGroup).map((k) => k.hit),
			count: new Set(wrong.map((k) => k.row.ref)).size
		});
	const inWrong = new Set(wrong.map((k) => k.row.ref));
	const rest = kept.filter((k) => !inWrong.has(k.row.ref));
	for (const k of rest) {
		const kind = k.row.kind as UnitKind;
		let g = groups.find((x) => x.kind === kind);
		if (!g) {
			const shown = new Set(rest.filter((r) => r.row.kind === kind).map((r) => r.row.ref));
			g = { kind, hits: [], count: Math.max(shown.size, count.get(kind) ?? 0) };
			groups.push(g);
		}
		if (g.hits.length < perGroup) g.hits.push(k.hit);
	}

	let answer: AnswerCard | null = null;
	const top = wrong[0] ?? kept[0];
	if (opts.card !== false && top && !partial && ANSWERABLE.includes(top.hit.kind)) {
		const other = kept.find((k) => k.row.ref !== top.row.ref);
		const clear = !other || top.hit.score >= other.hit.score * 1.2;
		const sure = (symptom && top.hit.kind === 'help') || (top.all && clear);
		if (sure) answer = await answerCard(db, scope, top.row, top.hit);
	}

	return {
		q,
		groups,
		total: groups.reduce((n, g) => n + g.count, 0),
		answer,
		corrected: fixed.length ? slots.map((s) => correctedWord(s)).join(' ') : null,
		partial,
		symptom: !!symptom,
		ranked: kept.map((k) => k.hit)
	};
}

/**
 * Chat search with filters (build E): `from:`, `in:`, `has:file|picture|link`, `after:`,
 * `before:`, `on:`. Every row is read through `visibleUnit`, the same rule as every other search,
 * so a room the person cannot open (the `chat:<room>` tokens, the doors of `accessForRoom`) gives
 * nothing, however it is filtered. The typed values are bound parameters of fixed predicates
 * (never part of the SQL text), each reduced to letters, numbers and joiners by `parseFilters`.
 * With words the match is the usual MATCH over the index; with none, the newest chat rows that
 * pass the filters. File-name rows are `chat:<message>:<file>`, so the message is the number
 * after `chat:`.
 */
export async function searchChatFiltered(
	db: D1Database,
	scope: Scope,
	words: string,
	f: ChatFilters,
	opts: { perGroup?: number; person?: string } = {}
): Promise<Found> {
	const q = words.trim().slice(0, 200);
	const limit = Math.min(opts.perGroup ?? 50, 100);
	const slots = contentWords(q).length ? slotsFor(q, await synonymGroups(db)) : [];
	// `mic*`: each word also matches as the start of a longer one, whatever its length.
	const starts = (s: Slot) =>
		`(${s.alts.map((a) => `"${a.term.replace(/"/g, '')}" *`).join(' OR ')})`;
	const match = slots.length ? (f.prefix ? slots.map(starts).join(' AND ') : matchFor(slots)) : '';
	const where = `u.kind = 'chat' AND ${visibleUnit('u')}
		AND ${CHAT_FILTER_EXISTS}
		AND (?11 = '' OR u.date >= ?11) AND (?12 = '' OR u.date <= ?12)`;
	// `is:saved` asks about the asker's own list only; with no key it can match nothing.
	const savedBy = f.saved ? (opts.person ? opts.person : '\u0000none') : '';
	const tail = [...chatFilterBinds(f), f.after, f.before, savedBy];
	const { results } = match
		? await db
				.prepare(
					`SELECT ${COLS}, ${BM} FROM search_fts JOIN search_units u ON u.id = search_fts.rowid
					 WHERE search_fts MATCH ?1 AND ${where} ORDER BY bm LIMIT ${limit}`
				)
				.bind(match, ...binds(scope), ...tail)
				.all<Row>()
		: await db
				.prepare(
					`SELECT ${COLS}, 0 AS bm FROM search_units u
					 WHERE ?1 = '' AND ${where} ORDER BY u.date DESC, u.seq LIMIT ${limit}`
				)
				.bind('', ...binds(scope), ...tail)
				.all<Row>();
	const terms = new Set(slots.flatMap((s) => s.alts.flatMap((a) => a.term.split(' '))));
	const hits = results.map((r, i) => toHit(r, terms, results.length - i));
	const count = new Set(hits.map((h) => h.ref)).size;
	return {
		q,
		groups: hits.length ? [{ kind: 'chat', hits, count }] : [],
		total: count,
		answer: null,
		corrected: null,
		partial: false,
		symptom: false,
		ranked: hits
	};
}

const correctedWord = (s: Slot) => s.alts.find((a) => a.from === 'typo')?.term ?? s.typed;

/** Filter chips for the results page: what this person's matches actually have. */
export async function facets(db: D1Database, scope: Scope, query: string) {
	const q = query.trim().slice(0, 200);
	const out = {
		kind: [] as { value: string; n: number }[],
		room: [] as { value: string; n: number }[],
		job: [] as { value: string; n: number }[],
		status: [] as { value: string; n: number }[]
	};
	if (!contentWords(q).length) return out;
	const slots = slotsFor(q, await synonymGroups(db));
	await correct(db, scope, slots);
	const rows = await matching(db, scope, matchFor(slots), {}, 400);
	const tally = (key: keyof typeof out, value: string, ref: string, seen: Set<string>) => {
		if (!value || seen.has(`${key}|${value}|${ref}`)) return;
		seen.add(`${key}|${value}|${ref}`);
		const e = out[key].find((x) => x.value === value);
		if (e) e.n++;
		else out[key].push({ value, n: 1 });
	};
	const seen = new Set<string>();
	for (const r of rows) {
		tally('kind', r.kind, r.ref, seen);
		tally('room', r.room, r.ref, seen);
		tally('status', r.status, r.ref, seen);
		for (const j of parseJobs(r.jobs)) tally('job', j, r.ref, seen);
	}
	out.kind.sort(
		(a, b) => UNIT_KINDS.indexOf(a.value as UnitKind) - UNIT_KINDS.indexOf(b.value as UnitKind)
	);
	return out;
}
