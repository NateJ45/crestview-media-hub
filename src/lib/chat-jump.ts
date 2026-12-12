// The quick switcher's matching and order (Ctrl or Cmd K, `JumpTo`). Pure, so a spec pins it.
// Behaviour copied from the chat apps people already know, none of their looks:
//   - empty: the room you were in before comes first (so Ctrl K then Enter goes back), then rooms
//     with something that names you, then the rest with unread messages, then rooms you visited
//     lately, then everything else;
//   - typing matches rooms, direct messages and people, fuzzily: the letters in order, and a letter
//     that starts a word counts for more than one in the middle of it;
//   - a leading @ limits the list to people, a leading # to rooms.

export type JumpKind = 'room' | 'dm' | 'person' | 'page';

export interface JumpOption {
	/** Stable key: a room id, `person:<pid>`, or a page key. */
	key: string;
	kind: JumpKind;
	label: string;
	/** Where it sits ("Av team", "Direct message"): shown beside the name and matched a little. */
	group: string;
	/** A person (kind 'person', or a one-to-one 'dm'): the opaque id the DM door takes. */
	pid?: string;
	unread: number;
	mentions: number;
	/** Muted by this person: never lifted by its unread count. */
	muted?: boolean;
	lastAt?: string | null;
	/** The room's tile (a semantics key). */
	sem: string;
	/** Where it goes (rooms, direct messages and pages). A person has none: the DM door opens it. */
	href?: string;
}

export type JumpMode = 'all' | 'people' | 'rooms';

/** The mode a typed query asks for, and the words left to match. */
export function parseJump(raw: string): { mode: JumpMode; words: string } {
	const t = raw.trimStart();
	if (t.startsWith('@')) return { mode: 'people', words: t.slice(1).trim() };
	if (t.startsWith('#')) return { mode: 'rooms', words: t.slice(1).trim() };
	return { mode: 'all', words: t.trim() };
}

const isWordChar = (c: string | undefined) => !!c && /[\p{L}\p{N}]/u.test(c);

function scoreFrom(q: string, t: string, start: number): number | null {
	let score = 0;
	let at = start;
	let prev = -2;
	for (const ch of q) {
		const found = t.indexOf(ch, at);
		if (found < 0) return null;
		const wordStart = found === 0 || !isWordChar(t[found - 1]);
		score += 1;
		if (wordStart) score += 4;
		if (found === prev + 1) score += 3;
		else score -= Math.min(found - (prev + 1), 6) * 0.25;
		prev = found;
		at = found + 1;
	}
	return score - start * 0.1;
}

/**
 * How well `query` matches `text` (higher is better), or null when its letters do not appear in
 * order. Case and spaces in the query do not matter. A match that opens the text, or opens a word,
 * beats one buried in a word; a whole-name prefix beats everything else.
 */
export function fuzzyScore(query: string, text: string): number | null {
	const q = [...query.toLowerCase()].filter((c) => !/\s/.test(c)).join('');
	const t = text.toLowerCase();
	if (!q) return 0;
	let best: number | null = null;
	for (let i = t.indexOf(q[0]); i >= 0; i = t.indexOf(q[0], i + 1)) {
		const s = scoreFrom(q, t, i);
		if (s !== null && (best === null || s > best)) best = s;
	}
	if (best === null) return null;
	if (t.startsWith(q)) best += 10;
	else if (t.split(/[^\p{L}\p{N}]+/u).some((w) => w.startsWith(q))) best += 6;
	return best;
}

const byRecent = (a: JumpOption, b: JumpOption) => (b.lastAt ?? '').localeCompare(a.lastAt ?? '');

/** What a person sees before typing: see the top of this file for the order. */
export function emptyOrder(
	options: readonly JumpOption[],
	opts: { previous?: string | null; visited?: readonly string[]; current?: string | null } = {}
): { option: JumpOption; previous?: boolean }[] {
	const here = opts.current ?? null;
	const rooms = options.filter((o) => o.key !== here);
	const live = (o: JumpOption) => !o.muted;
	const used = new Set<string>();
	const out: { option: JumpOption; previous?: boolean }[] = [];
	const take = (o: JumpOption | undefined, previous = false) => {
		if (!o || used.has(o.key)) return;
		used.add(o.key);
		out.push(previous ? { option: o, previous: true } : { option: o });
	};
	take(
		rooms.find((o) => o.key === opts.previous),
		true
	);
	for (const o of rooms.filter((o) => o.mentions > 0 && live(o)).sort(byRecent)) take(o);
	for (const o of rooms.filter((o) => o.unread > 0 && live(o)).sort(byRecent)) take(o);
	for (const k of opts.visited ?? []) take(rooms.find((o) => o.key === k));
	for (const o of rooms.filter((o) => o.kind === 'page')) take(o);
	for (const o of rooms) take(o);
	return out;
}

/** The matches for a typed query, best first. People are left out of nothing: they are options too. */
export function rankJump(
	options: readonly JumpOption[],
	raw: string,
	opts: { previous?: string | null; visited?: readonly string[]; current?: string | null } = {}
): { option: JumpOption; previous?: boolean }[] {
	const { mode, words } = parseJump(raw);
	const pool = options.filter((o) =>
		mode === 'people'
			? o.kind === 'person' || (o.kind === 'dm' && !!o.pid)
			: mode === 'rooms'
				? o.kind === 'room'
				: true
	);
	if (!words) {
		// Before typing: the rooms you would want (people only when asked for with @).
		if (mode === 'all')
			return emptyOrder(
				options.filter((o) => o.kind !== 'person'),
				opts
			);
		return emptyOrder(
			pool.filter((o) => o.kind !== 'page'),
			{ ...opts, previous: null, current: null }
		);
	}
	const seen = new Map((opts.visited ?? []).map((k, i) => [k, i]));
	const scored = pool.flatMap((o) => {
		const own = fuzzyScore(words, o.label);
		const withGroup = o.group ? fuzzyScore(words, `${o.label} ${o.group}`) : null;
		const s = own ?? (withGroup === null ? null : withGroup * 0.5);
		return s === null ? [] : [{ o, s: s + (o.key === opts.current ? -0.5 : 0) }];
	});
	scored.sort(
		(a, b) =>
			b.s - a.s ||
			Number(b.o.mentions > 0) - Number(a.o.mentions > 0) ||
			Number(b.o.unread > 0) - Number(a.o.unread > 0) ||
			(seen.get(a.o.key) ?? 99) - (seen.get(b.o.key) ?? 99) ||
			byRecent(a.o, b.o) ||
			a.o.label.localeCompare(b.o.label)
	);
	return scored.map((x) => ({ option: x.o }));
}

// ---------- the rooms you were in (this tab only, never stored) ----------

const VISITS_MAX = 12;

/** Newest first, each room once. */
export function noteVisit(visited: readonly string[], room: string): string[] {
	return [room, ...visited.filter((r) => r !== room)].slice(0, VISITS_MAX);
}

/** The room you were in before the one you are in now. */
export const previousVisit = (visited: readonly string[], current: string | null): string | null =>
	visited.find((r) => r !== current) ?? null;
