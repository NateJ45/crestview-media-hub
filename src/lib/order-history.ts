// What changed between two copies of an order, in plain words (docs/FEATURE-RULES.md "Order
// history"). Pure, so the History panel, the server and the specs share it. One sentence a change,
// never an id and never a cue.
import { kindLabel } from './content/order.js';
import { NOTE_WORDS } from './order-send.js';
import { lengthWords, liveItems } from './service-order-edit.js';
import { NOTE_TEAMS, type ServiceItem } from './service-order.js';

export const HISTORY_KINDS = [
	'kept',
	'start',
	'save',
	'share',
	'unshare',
	'archive',
	'restore'
] as const;
export type HistoryKind = (typeof HISTORY_KINDS)[number];

/** One entry of the History panel, newest first. */
export interface HistoryEntry {
	id: number;
	kind: HistoryKind;
	/** First name of who did it. */
	by: string;
	at: string;
	/** What is different from the entry before; empty for the first, a share and an unshare. */
	changes: string[];
	/** The order as it stood then. */
	lines: { title: string; key: string; length: string }[];
	/** The same as the order now, so there is nothing to put back. */
	current: boolean;
}

export interface OrderHistory {
	/** The version the panel was read at: putting one back names it. */
	version: number;
	entries: HistoryEntry[];
}

const named = (i: ServiceItem) => i.title || 'an item with no name';

/** The fewest items to call moved: everything outside the longest run that kept its order. */
function movedIds(before: readonly string[], after: readonly string[]): Set<string> {
	const at = new Map(before.map((id, n) => [id, n]));
	const seq = after.map((id) => at.get(id)!);
	const best = seq.map(() => 1);
	const prev = seq.map(() => -1);
	for (let i = 0; i < seq.length; i++)
		for (let j = 0; j < i; j++)
			if (seq[j] < seq[i] && best[j] + 1 > best[i]) {
				best[i] = best[j] + 1;
				prev[i] = j;
			}
	const kept = new Set<string>();
	for (let i = best.indexOf(Math.max(0, ...best)); i >= 0; i = prev[i]) kept.add(after[i]);
	return new Set(after.filter((id) => !kept.has(id)));
}

/** Every change a reader would notice, in the order of the new list; removals last. */
export function changesBetween(
	before: readonly ServiceItem[],
	after: readonly ServiceItem[]
): string[] {
	const was = new Map(liveItems(before).map((i) => [i.id, i]));
	const now = liveItems(after);
	const nowIds = new Set(now.map((i) => i.id));
	const moved = movedIds(
		[...was.keys()].filter((id) => nowIds.has(id)),
		now.filter((i) => was.has(i.id)).map((i) => i.id)
	);
	const out: string[] = [];
	for (const i of now) {
		const w = was.get(i.id);
		const t = named(i);
		if (!w) {
			out.push(`Added ${t}${i.length ? ` (${lengthWords(i.length)})` : ''}`);
			continue;
		}
		if (w.title !== i.title) out.push(`Renamed ${named(w)} to ${t}`);
		if (moved.has(i.id)) out.push(`Moved ${t}`);
		else if (w.section !== i.section) out.push(`Put ${t} under ${i.section}`);
		if (w.length !== i.length)
			out.push(
				i.length
					? `${t}: length ${w.length ? `${lengthWords(w.length)} to ` : ''}${lengthWords(i.length)}`
					: `${t}: length taken off`
			);
		if (w.who !== i.who)
			out.push(i.who ? `${t}: led by ${i.who}` : `${t}: nobody named to lead it`);
		if (w.kind !== i.kind) out.push(`${t}: now ${kindLabel(i.kind)}`);
		if (w.songKey !== i.songKey && i.setlistId === null)
			out.push(i.songKey ? `${t}: key ${i.songKey}` : `${t}: key taken off`);
		for (const team of NOTE_TEAMS)
			if ((w.notes[team] ?? '') !== (i.notes[team] ?? ''))
				out.push(
					`${t}: ${NOTE_WORDS[team]} note ${!i.notes[team] ? 'taken off' : w.notes[team] ? 'changed' : 'added'}`
				);
	}
	for (const [id, w] of was) if (!nowIds.has(id)) out.push(`Removed ${named(w)}`);
	return out;
}

/** Two versions read the same to a person: removed items and the links between services do not count. */
export const versionSig = (items: readonly ServiceItem[]) =>
	JSON.stringify(liveItems(items).map(({ twin: _t, ...i }) => i));

/** The line at the top of an entry. */
export function historyTitle(e: Pick<HistoryEntry, 'kind' | 'changes'>): string {
	if (e.kind === 'kept') return 'The order when history began';
	if (e.kind === 'start') return 'Started the order';
	if (e.kind === 'share') return 'Showed it on the page';
	if (e.kind === 'unshare') return 'Took it off the page';
	if (e.kind === 'archive') return 'Put the order away';
	if (e.kind === 'restore') return 'Put an earlier version back';
	const n = e.changes.length;
	return n === 1 ? e.changes[0] : n ? `${n} changes` : 'Saved, nothing different';
}
