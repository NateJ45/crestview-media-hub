// The document that came in as a starting order, and what a newer one says differently
// (docs/FEATURE-RULES.md "The document as the order"). Pure, so the fill, the editor, its actions
// and the specs share every rule. The document gives names, people and notes; the service's usual
// order gives the headings and lengths it does not. Nothing is made up: what has no place is handed
// back in words (`left`) for a leader to place. Never lyrics: a song is its title.
import type { ServiceOrder } from './content/order.js';
import { LENGTH_MAX } from './lengths.js';
import { changeList } from './order-history.js';
import { blankItem, liveItems } from './service-order-edit.js';
import { itemsFromOrder, SERVICE_ORDER_LIMITS, type ServiceItem } from './service-order.js';
import type { ServiceName } from './team.js';
import { usualItemFor, weekOrder, type ParsedBlocking, type ParsedOrder } from './worship.js';

const L = SERVICE_ORDER_LIMITS;

/** What the document says about one item, kept so the next document can be compared with it. */
export interface DocLine {
	/** The order's item. */
	id: string;
	heading: string;
	title: string;
	kind: ServiceItem['kind'];
	who: string;
	/** Where they stand. Lines kept before 2026-12-19 have none, and are never compared on it. */
	where?: string;
	note: string;
	/** The usual order's item it matched ('' = none). */
	usual: string;
}

/** A line that could not be placed, in its own words. */
export interface LeftLine {
	id: string;
	text: string;
}

export interface DocOrder {
	items: ServiceItem[];
	/** One for each item, in the same order. */
	lines: DocLine[];
	left: LeftLine[];
}

/** A short stable id from words: the same words always give the same one. */
export function shortHash(words: string): string {
	let a = 0x811c9dc5;
	let b = 0x1000193;
	for (const ch of words) {
		a = Math.imul(a ^ ch.codePointAt(0)!, 0x01000193) >>> 0;
		b = Math.imul(b ^ ch.codePointAt(0)!, 0x5bd1e995) >>> 0;
	}
	return a.toString(36) + b.toString(36);
}

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();
const norm = (s: string) =>
	s
		.toLowerCase()
		.replace(/[^\p{L}\p{N}]+/gu, ' ')
		.trim();

/** Cut at a word with "…" when it is too long. The whole of it is always kept somewhere else. */
export function clipWords(s: string, max: number): string {
	if (s.length <= max) return s;
	const cut = s.slice(0, max - 1);
	const space = cut.lastIndexOf(' ');
	return `${(space > max / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/** The lines with ids; the same words twice are two lines. */
function leftLines(texts: readonly string[]): LeftLine[] {
	const seen = new Map<string, number>();
	return texts.map(oneLine).flatMap((text) => {
		if (!text) return [];
		const n = (seen.get(text) ?? 0) + 1;
		seen.set(text, n);
		return [{ id: `u${shortHash(`${text}|${n}`)}`, text }];
	});
}

/** Indexes of the longest run of `at` that never goes back (-1 entries are left out). */
function steady(at: readonly number[]): Set<number> {
	const best: number[] = at.map((v) => (v < 0 ? 0 : 1));
	const prev = at.map(() => -1);
	for (let i = 0; i < at.length; i++) {
		if (at[i] < 0) continue;
		for (let j = 0; j < i; j++)
			if (at[j] >= 0 && at[j] <= at[i] && best[j] + 1 > best[i]) {
				best[i] = best[j] + 1;
				prev[i] = j;
			}
	}
	const out = new Set<number>();
	for (let i = best.indexOf(Math.max(0, ...best)); i >= 0 && at[i] >= 0; i = prev[i]) out.add(i);
	return out;
}

/**
 * The document as an order's items. `usual` is the published usual order of the service it is filed
 * under: an item takes the part of the service its usual item is in (parts never go back and forth:
 * one out of step stays with the item before it) and that item's length when the document gives
 * none, shared out when several items stand where the usual order has one. `chart` is the blocking
 * chart that came with it: where each person stands, when the document does not say.
 */
export function orderFromDoc(
	docId: string,
	service: ServiceName,
	parsed: ParsedOrder,
	usual: ServiceOrder,
	chart: ParsedBlocking | null = null
): DocOrder {
	// An order holds so many items; any after that are handed back in words.
	const kept = { ...parsed, items: parsed.items.slice(0, L.items) };
	const spare = parsed.items
		.slice(L.items)
		.map((l) =>
			[l.heading, l.title, l.who, ...l.notes, ...(l.directions ?? [])].filter(Boolean).join(', ')
		);

	const week = weekOrder(service, kept, chart, usual);
	const places = week.sections.flatMap((s) => s.items.map((i) => oneLine(i.where ?? '')));
	const titles = week.sections.flatMap((s) => s.items.map((i) => i.title));
	const used = new Set<string>();
	const ids = kept.items.map((l, n) => {
		let id = `d${shortHash(`${docId}|${n}|${l.heading}|${l.title}`)}`;
		while (used.has(id)) id += 'x';
		used.add(id);
		return id;
	});
	const base = itemsFromOrder({
		...week,
		sections: week.sections.map((s) => ({
			...s,
			items: s.items.map((i, n) => ({ ...i, id: ids[n] }))
		}))
	});

	const usualPart = new Map<string, number>();
	usual.sections.forEach((s, part) => s.items.forEach((i) => i.id && usualPart.set(i.id, part)));
	const match = kept.items.map((l) => usualItemFor(service, l.heading, usual)?.item ?? null);
	const parts = match.map((m) => (m?.id ? (usualPart.get(m.id) ?? -1) : -1));
	const keep = steady(parts);
	const firstPart = parts.find((_, n) => keep.has(n));
	let section = firstPart === undefined ? 'Worship' : usual.sections[firstPart].title;
	const uses = new Map<string, number>();
	for (const m of match) if (m?.id) uses.set(m.id, (uses.get(m.id) ?? 0) + 1);

	const lines: DocLine[] = [];
	const items = base.map((item, n): ServiceItem => {
		const l = kept.items[n];
		const m = match[n];
		if (keep.has(n)) section = usual.sections[parts[n]].title;
		const named = oneLine(l.title);
		const song = item.kind === 'song';
		const full = !named ? titles[n] : song ? named : `${titles[n]}: ${named}`;
		const title = clipWords(full, L.title);
		const who = clipWords(oneLine(l.who), L.who);
		const where = clipWords(places[n], L.where);
		// The note: what has no field of its own. A song's other lines may be its words, so they are
		// never put on the order; they wait beside it.
		const extras = [
			...(title !== full ? [full] : []),
			...(who !== oneLine(l.who) ? [oneLine(l.who)] : []),
			...(l.hymn && named && song ? [`Hymn ${l.hymn}`] : []),
			...(where !== places[n] ? [`Where: ${places[n]}`] : []),
			...(song ? [] : l.notes.map(oneLine)),
			...(l.directions ?? []).map(oneLine)
		].filter(Boolean);
		if (song) spare.push(...l.notes);
		let note = '';
		for (const x of extras) {
			const next = note ? `${note}; ${x}` : x;
			if (next.length <= L.note) note = next;
			else spare.push(x);
		}
		const usualLength = m?.id && m.length ? Math.round(m.length / uses.get(m.id)!) : 0;
		lines.push({
			id: item.id,
			heading: l.heading,
			title,
			kind: item.kind,
			who,
			where,
			note,
			usual: m?.id ?? ''
		});
		const { where: _where, ...rest } = item;
		return {
			...rest,
			section: clipWords(section, L.section),
			title,
			who,
			...(where ? { where } : {}),
			length: item.length || Math.min(usualLength, LENGTH_MAX),
			notes: note ? { worship: note } : {}
		};
	});
	return { items, lines, left: leftLines([...(parsed.left ?? []), ...spare]) };
}

/** An item made from a line that could not be placed. Its whole words are kept in the note. */
export function itemFromLeft(line: LeftLine, section: string): ServiceItem {
	const title = clipWords(line.text, L.title);
	return {
		...blankItem(section),
		title,
		notes: title === line.text ? {} : { worship: clipWords(line.text, L.note) },
		from: line.id
	};
}

/** The lines still waiting: not on the order, and not left out by a leader. */
export function waitingLines(
	left: readonly LeftLine[],
	items: readonly ServiceItem[],
	dropped: readonly string[]
): LeftLine[] {
	const gone = new Set([...dropped, ...liveItems(items).map((i) => i.from ?? '')]);
	return left.filter((l) => !gone.has(l.id));
}

// ---------- a newer document ----------

type Change =
	| { kind: 'add'; id: string; item: ServiceItem; after: string[] }
	| { kind: 'edit'; id: string; patch: Partial<ServiceItem> }
	| { kind: 'move'; id: string; after: string[] }
	| { kind: 'remove'; id: string };

/** `key` names this exact change, so using one twice or after the document moved on does nothing. */
export type DocChange = Change & { key: string };

/** For each of `to`, the index in `from` of the same thing (-1 = none): tried in turn, each used once. */
function pairUp<A, B>(
	from: readonly A[],
	to: readonly B[],
	tests: ((a: A, b: B) => boolean)[]
): number[] {
	const used = new Set<number>();
	const out = to.map(() => -1);
	for (const same of tests)
		to.forEach((b, n) => {
			if (out[n] >= 0) return;
			const at = from.findIndex((a, i) => !used.has(i) && same(a, b));
			if (at < 0) return;
			used.add(at);
			out[n] = at;
		});
	return out;
}

/** Ids that are out of step: everything outside the longest run that kept its order. */
function outOfStep(before: readonly string[], after: readonly string[]): Set<string> {
	const at = new Map(before.map((id, n) => [id, n]));
	const both = after.filter((id) => at.has(id));
	const kept = steady(both.map((id) => at.get(id)!));
	return new Set(both.filter((_, n) => !kept.has(n)));
}

/**
 * What a newer document says that the order does not have yet. `base` is what the order last took
 * from a document: only what the new one changed since is offered, so nobody's own changes are ever
 * called a difference. Without one (an order planned by hand) the document is compared with the
 * order itself, and only what it names is offered, never a removal or a move. Also the document's
 * lines with the order's ids: the next base.
 */
export function docChanges(
	base: readonly DocLine[] | null,
	mine: readonly ServiceItem[],
	doc: Pick<DocOrder, 'items' | 'lines'>
): { changes: DocChange[]; lines: DocLine[] } {
	const live = liveItems(mine);
	const here = new Map(live.map((i) => [i.id, i]));
	const known = new Set(mine.map((i) => i.id));
	const was = new Map((base ?? []).map((l) => [l.id, l]));

	const toBase = pairUp(base ?? [], doc.lines, [
		(a, b) => norm(a.heading) === norm(b.heading) && norm(a.title) === norm(b.title),
		(a, b) => !!norm(b.title) && norm(a.title) === norm(b.title),
		(a, b) => norm(a.heading) === norm(b.heading)
	]);
	// Anything the document has that its last copy did not may already be on the order by hand.
	const free = live.filter((i) => !was.has(i.id));
	const toMine = pairUp(
		free,
		doc.lines.filter((_, n) => toBase[n] < 0),
		[
			(a, b) => a.id === b.id,
			(a, b) => norm(a.title) === norm(b.title),
			(a, b) => !base && !!b.usual && a.id === b.usual
		]
	);
	let f = 0;
	const lines = doc.lines.map((l, n): DocLine => {
		if (toBase[n] >= 0) return { ...l, id: base![toBase[n]].id };
		const at = toMine[f++];
		return at >= 0 ? { ...l, id: free[at].id } : l;
	});

	const changes: DocChange[] = [];
	const push = (c: Change) =>
		changes.push({ ...c, key: `${c.kind}-${c.id}-${shortHash(JSON.stringify(c))}` });
	const before = (n: number) =>
		lines
			.slice(0, n)
			.map((l) => l.id)
			.reverse();

	lines.forEach((l, n) => {
		const item = here.get(l.id);
		const old = was.get(l.id);
		if (!item) {
			// Removed by a leader, or taken from the last document and gone since: that stands.
			if (!known.has(l.id) && !old)
				push({ kind: 'add', id: l.id, item: doc.items[n], after: before(n) });
			return;
		}
		const patch: Partial<ServiceItem> = {};
		const newTitle = old
			? norm(old.title) !== norm(l.title)
			: !base && norm(l.title) !== norm(l.heading);
		if (newTitle && norm(item.title) !== norm(l.title)) {
			patch.title = l.title;
			// Another song: its links and key were the old one's.
			Object.assign(patch, { songId: null, setlistId: null, songKey: '' });
		}
		if (old && old.kind !== l.kind && item.kind !== l.kind) patch.kind = l.kind;
		if ((old ? old.who !== l.who : !base && !!l.who) && item.who !== l.who) patch.who = l.who;
		const where = l.where ?? '';
		if (
			(old ? old.where !== undefined && old.where !== where : !base && !!where) &&
			(item.where ?? '') !== where
		)
			patch.where = where;
		const note = item.notes.worship ?? '';
		if ((old ? old.note !== l.note : !base && !!l.note) && note !== l.note) {
			// A note a leader wrote is kept, with the document's after it, when both fit.
			const own = !!note && note !== (old?.note ?? '');
			if (!own || (l.note && !note.includes(l.note))) {
				const both = own ? `${note}; ${l.note}` : l.note;
				const { worship: _was, ...others } = item.notes;
				const next = both.length <= L.note ? both : l.note;
				patch.notes = next ? { ...others, worship: next } : others;
			}
		}
		if (Object.keys(patch).length) push({ kind: 'edit', id: l.id, patch });
	});

	if (base) {
		const ids = lines.map((l) => l.id);
		const theyMoved = outOfStep(
			base.map((l) => l.id),
			ids
		);
		const still = outOfStep(
			live.map((i) => i.id),
			ids
		);
		lines.forEach((l, n) => {
			if (theyMoved.has(l.id) && still.has(l.id))
				push({ kind: 'move', id: l.id, after: before(n) });
		});
		const now = new Set(ids);
		for (const l of base) if (!now.has(l.id) && here.has(l.id)) push({ kind: 'remove', id: l.id });
	}
	return { changes, lines };
}

/** The order with these changes made. An added or moved item joins the part of the one it follows. */
export function applyDocChanges(
	mine: readonly ServiceItem[],
	changes: readonly DocChange[]
): ServiceItem[] {
	let live = liveItems(mine);
	const gone = mine.filter((i) => i.archived);
	const put = (item: ServiceItem, after: readonly string[]) => {
		const prev = after.find((id) => live.some((i) => i.id === id));
		const at = prev ? live.findIndex((i) => i.id === prev) + 1 : 0;
		const section = (live[at - 1] ?? live[0])?.section ?? item.section;
		live = [...live.slice(0, at), { ...item, section }, ...live.slice(at)];
	};
	for (const c of changes) {
		const item = live.find((i) => i.id === c.id);
		if (c.kind === 'add') {
			if (!mine.some((i) => i.id === c.id)) put(c.item, c.after);
		} else if (!item) continue;
		else if (c.kind === 'edit') live = live.map((i) => (i === item ? { ...i, ...c.patch } : i));
		else {
			live = live.filter((i) => i !== item);
			if (c.kind === 'move') put(item, c.after);
			else gone.push({ ...item, archived: true });
		}
	}
	return [...live, ...gone];
}

/** One change in plain words, worked out by the same comparison the history uses. */
export const docChangeWords = (mine: readonly ServiceItem[], c: DocChange): string[] =>
	changeList(mine, applyDocChanges(mine, [c])).map((x) => x.words);
