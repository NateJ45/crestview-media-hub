// Pure helpers for the guide reader: tree order, breadcrumbs, previous and next, wording for
// dates. No server imports, so the browser, the server loads and the tests all share them.
import type { WikiPageSummary, WikiTreeNode } from './types.js';

/** Every page in reading order: depth first, each page before its children. */
export function flattenTree(tree: WikiTreeNode[]): WikiTreeNode[] {
	const out: WikiTreeNode[] = [];
	const walk = (nodes: WikiTreeNode[]) => {
		for (const n of nodes) {
			out.push(n);
			walk(n.children);
		}
	};
	walk(tree);
	return out;
}

/** The page's ancestors from the top down, not including the page itself. */
export function breadcrumb(tree: WikiTreeNode[], id: string): WikiPageSummary[] {
	const find = (nodes: WikiTreeNode[], trail: WikiTreeNode[]): WikiTreeNode[] | null => {
		for (const n of nodes) {
			if (n.id === id) return trail;
			const hit = find(n.children, [...trail, n]);
			if (hit) return hit;
		}
		return null;
	};
	return (find(tree, []) ?? []).map(summary);
}

/** The page before and after this one in reading order (null at either end). */
export function prevNext(
	tree: WikiTreeNode[],
	id: string
): { prev: WikiPageSummary | null; next: WikiPageSummary | null } {
	const flat = flattenTree(tree);
	const i = flat.findIndex((n) => n.id === id);
	if (i < 0) return { prev: null, next: null };
	return {
		prev: i > 0 ? summary(flat[i - 1]) : null,
		next: i < flat.length - 1 ? summary(flat[i + 1]) : null
	};
}

export function findNode(tree: WikiTreeNode[], id: string): WikiTreeNode | null {
	for (const n of flattenTree(tree)) if (n.id === id) return n;
	return null;
}

/** How many guides sit under this one, at any depth. */
export function descendantCount(node: WikiTreeNode): number {
	return node.children.reduce((n, c) => n + 1 + descendantCount(c), 0);
}

/** Ids of the page and every ancestor: the branches of the tree that start open. */
export function openIds(tree: WikiTreeNode[], id: string): Set<string> {
	const ids = new Set<string>(breadcrumb(tree, id).map((p) => p.id));
	ids.add(id);
	return ids;
}

/** Strip `children` so a node is a plain summary (keeps what the page sends to the browser small). */
function summary(n: WikiPageSummary): WikiPageSummary {
	const { children: _c, ...rest } = n as WikiTreeNode;
	return rest;
}

/** Newest first. */
export function recentlyUpdated(pages: WikiPageSummary[], n = 5): WikiPageSummary[] {
	return [...pages].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, n);
}

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/**
 * Plain wording for "when": "just now", "12 minutes ago", "3 hours ago", "yesterday",
 * "4 days ago", then a date ("12 March", with the year when it is not this year). Based on
 * elapsed time and a fixed time zone, so the server and the browser say the same thing.
 */
export function relativeDate(iso: string, now: Date = new Date()): string {
	const then = new Date(iso);
	const t = then.getTime();
	if (Number.isNaN(t)) return '';
	const diff = now.getTime() - t;
	if (diff < MIN) return 'just now';
	if (diff < HOUR) {
		const m = Math.floor(diff / MIN);
		return `${m} ${m === 1 ? 'minute' : 'minutes'} ago`;
	}
	if (diff < DAY) {
		const h = Math.floor(diff / HOUR);
		return `${h} ${h === 1 ? 'hour' : 'hours'} ago`;
	}
	if (diff < 2 * DAY) return 'yesterday';
	if (diff < 7 * DAY) return `${Math.floor(diff / DAY)} days ago`;
	return shortDate(then, now);
}

const ZONE = 'America/New_York';

export function shortDate(d: Date, now: Date = new Date()): string {
	const year = (x: Date) =>
		new Intl.DateTimeFormat('en-US', { timeZone: ZONE, year: 'numeric' }).format(x);
	const opts: Intl.DateTimeFormatOptions = {
		timeZone: ZONE,
		day: 'numeric',
		month: 'long',
		...(year(d) === year(now) ? {} : { year: 'numeric' })
	};
	return new Intl.DateTimeFormat('en-GB', opts).format(d);
}

/** "Last edited 3 days ago by Sam" (the name is left out when there is none). */
export function editedLine(iso: string, by: string, now: Date = new Date()): string {
	const when = relativeDate(iso, now);
	if (!when) return '';
	const recent = now.getTime() - new Date(iso).getTime() < 7 * DAY;
	const who = by && by !== 'Import' ? ` by ${by}` : '';
	return `Last edited ${recent ? '' : 'on '}${when}${who}`;
}

/** A snippet cut into plain and highlighted pieces, so it renders with <mark> and no HTML. */
export function markSegments(
	snippet: string,
	marks: [number, number][]
): { text: string; mark: boolean }[] {
	const out: { text: string; mark: boolean }[] = [];
	let at = 0;
	for (const [start, end] of [...marks].sort((a, b) => a[0] - b[0])) {
		const s = Math.max(start, at);
		const e = Math.min(end, snippet.length);
		if (e <= s) continue;
		if (s > at) out.push({ text: snippet.slice(at, s), mark: false });
		out.push({ text: snippet.slice(s, e), mark: true });
		at = e;
	}
	if (at < snippet.length) out.push({ text: snippet.slice(at), mark: false });
	return out;
}
