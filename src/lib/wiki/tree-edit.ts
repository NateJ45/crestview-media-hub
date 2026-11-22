// Tree helpers for the guide list: flatten for display, where a page may move to, and the
// position a "Place" choice means. Pure and browser-safe.
import type { WikiPageSummary, WikiTreeNode } from './types.js';

export interface FlatRow {
	page: WikiPageSummary;
	depth: number;
	/** Pages anywhere below this one. */
	below: number;
}

const countBelow = (n: WikiTreeNode): number =>
	n.children.reduce((sum, c) => sum + 1 + countBelow(c), 0);

/** The tree in reading order (parents before children), with depth. */
export function flattenTree(nodes: WikiTreeNode[], depth = 0): FlatRow[] {
	return nodes.flatMap((n) => [
		{ page: n, depth, below: countBelow(n) },
		...flattenTree(n.children, depth + 1)
	]);
}

/** A guide to pick from a list: where it goes, or what to link to. */
export interface GuideChoice {
	id: string;
	title: string;
	slug: string;
	depth: number;
}

export interface ParentChoice {
	id: string;
	title: string;
	depth: number;
}

/** Pages a page may sit under: not itself and not anything below it. */
export function parentChoices(rows: FlatRow[], movingId?: string): ParentChoice[] {
	const out: ParentChoice[] = [];
	let skipDepth: number | null = null;
	for (const r of rows) {
		if (skipDepth !== null) {
			if (r.depth > skipDepth) continue;
			skipDepth = null;
		}
		if (movingId && r.page.id === movingId) {
			skipDepth = r.depth;
			continue;
		}
		out.push({ id: r.page.id, title: r.page.title, depth: r.depth });
	}
	return out;
}

const order = (a: WikiPageSummary, b: WikiPageSummary) =>
	a.position - b.position || a.title.localeCompare(b.title);

/** The pages that would be the neighbours of `movingId` under `parentId`, in order. */
export function siblingsUnder(
	pages: WikiPageSummary[],
	parentId: string | null,
	movingId?: string
): WikiPageSummary[] {
	return pages.filter((p) => p.parentId === parentId && p.id !== movingId).sort(order);
}

/**
 * The position a "Place" choice means among the new siblings (not counting the page itself):
 * 'first', 'last', or 'after:<sibling id>'. Anything else means last.
 */
export function placeToPosition(
	pages: WikiPageSummary[],
	movingId: string,
	parentId: string | null,
	place: string
): number {
	const sibs = siblingsUnder(pages, parentId, movingId);
	if (place === 'first') return 0;
	if (place.startsWith('after:')) {
		const i = sibs.findIndex((p) => p.id === place.slice(6));
		if (i >= 0) return i + 1;
	}
	return sibs.length;
}

/** A web address for a new page: the parent's address and the title in lowercase with dashes. */
export function suggestSlug(parentSlug: string, title: string): string {
	const seg =
		title
			.normalize('NFD')
			.replace(/[̀-ͯ]/g, '')
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-+|-+$/g, '') || '';
	if (!seg) return '';
	return (parentSlug ? parentSlug + '/' : '') + seg;
}

/** "1 guide" / "3 guides". */
export const guideCount = (n: number): string => `${n} ${n === 1 ? 'guide' : 'guides'}`;
