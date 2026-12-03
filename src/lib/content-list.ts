// All content (/admin/content): the state word on a row and the search and Status narrowing.
// Pure. The words come from the editors' own state rules (`docState`, via `content-status.ts`)
// and from `semantics.ts` (`state-live`, `state-draft`, `state-scheduled`, `state-unpublished`);
// this file adds no vocabulary of its own.
import type { DocStateKey } from '#lib/editor/doc-state.js';

export type RowState = 'live' | 'draft' | 'scheduled' | 'changes';

/** The row's state: a plan wins, then the stored state. Built-in words (null) have none. */
export function rowState(state: DocStateKey | null, scheduled: boolean): RowState | null {
	if (scheduled) return 'scheduled';
	if (state === 'live') return 'live';
	if (state === 'draft') return 'draft';
	if (state === 'live-changes') return 'changes';
	return null;
}

/** The `StatusChip` key for a state. */
export const CHIP: Record<RowState, string> = {
	live: 'state-live',
	draft: 'state-draft',
	scheduled: 'state-scheduled',
	changes: 'state-unpublished'
};

/** The Status menu, in the order people think of it. */
export const STATUS_OPTIONS: { value: RowState; label: string }[] = [
	{ value: 'live', label: 'Live' },
	{ value: 'draft', label: 'Draft' },
	{ value: 'scheduled', label: 'Scheduled' },
	{ value: 'changes', label: 'Changes not published' }
];

export interface ListRowData {
	name: string;
	hint: string;
	rowState: RowState | null;
}
export interface ListGroup<R extends ListRowData> {
	key: string;
	label: string;
	rows: R[];
}

/** Narrows every group in place; a group with no row left drops out. Words match name, hint
 *  and the group's own name, every word needed. */
export function narrow<R extends ListRowData>(
	groups: ListGroup<R>[],
	query: string,
	status: RowState | ''
): ListGroup<R>[] {
	const words = query.toLowerCase().split(/\s+/).filter(Boolean);
	return groups
		.map((g) => ({
			...g,
			rows: g.rows.filter((r) => {
				if (status && r.rowState !== status) return false;
				const hay = `${r.name} ${r.hint} ${g.label}`.toLowerCase();
				return words.every((w) => hay.includes(w));
			})
		}))
		.filter((g) => g.rows.length > 0);
}
