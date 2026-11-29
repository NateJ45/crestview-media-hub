// The pure rules behind the StageBoard kit component (a kanban of stages): which cards sit in
// which column, where a card may go, and the optimistic move that rolls back when the save
// fails. No DOM here, so every rule is tested on its own (stage-board.spec.ts).

export interface Stage {
	id: string;
	label: string;
	/** One quiet line under the column name. */
	hint?: string;
	/** Starts folded (a "Not going ahead" column): the head stays, the cards show on open. */
	collapsed?: boolean;
	/** A key in #lib/semantics.ts for the column's icon and hue. */
	sem?: string;
}

export interface BoardCard {
	id: string;
	stage: string;
}

/** Stage a card is shown in instead of the one the server gave, while a move is saving. */
export type Overrides = Record<string, string>;

export type CanMove<T extends BoardCard> = (card: T, to: string) => boolean;

/** The cards as the screen shows them: a move in flight counts as done. */
export function withOverrides<T extends BoardCard>(cards: T[], overrides: Overrides): T[] {
	return cards.map((c) =>
		overrides[c.id] && overrides[c.id] !== c.stage ? { ...c, stage: overrides[c.id] } : c
	);
}

/** One list per stage, in stage order, cards in the order given. Unknown stages are dropped. */
export function groupByStage<T extends BoardCard>(
	stages: Stage[],
	cards: T[]
): Record<string, T[]> {
	const out: Record<string, T[]> = Object.fromEntries(stages.map((s) => [s.id, []]));
	for (const c of cards) out[c.stage]?.push(c);
	return out;
}

/** The stages this card may be moved to (never the one it is in). */
export function targetsFor<T extends BoardCard>(
	card: T,
	stages: Stage[],
	canMove: CanMove<T>
): Stage[] {
	return stages.filter((s) => s.id !== card.stage && canMove(card, s.id));
}

export type MoveResult = { ok: true } | { ok: false; message: string };

export const MOVE_REFUSED = 'That move is not allowed.';
export const MOVE_FAILED = 'That did not save, so the card is back where it was.';

export interface MoveDeps<T extends BoardCard> {
	/** The card as shown now (its stage includes any move in flight). */
	card: T;
	to: string;
	canMove: CanMove<T>;
	getOverrides: () => Overrides;
	setOverrides: (next: Overrides) => void;
	/** Saves the move. Throws, or rejects, with a message in plain words when it cannot. */
	onmove: (card: T, to: string) => Promise<void> | void;
}

/**
 * Show the card in its new column at once, save, and put it back (touching only this card)
 * when the save fails. A move that is not allowed changes nothing.
 */
export async function runMove<T extends BoardCard>(d: MoveDeps<T>): Promise<MoveResult> {
	const { card, to } = d;
	if (card.stage === to || !d.canMove(card, to)) return { ok: false, message: MOVE_REFUSED };
	const before = d.getOverrides();
	const had = before[card.id];
	d.setOverrides({ ...before, [card.id]: to });
	try {
		await d.onmove(card, to);
		return { ok: true };
	} catch (e) {
		const now = { ...d.getOverrides() };
		if (had === undefined) delete now[card.id];
		else now[card.id] = had;
		d.setOverrides(now);
		const message = e instanceof Error && e.message ? e.message : MOVE_FAILED;
		return { ok: false, message };
	}
}

/** "Sam is now in Contacted." for the screen-reader announcement. */
export const movedWords = (label: string, stage: Stage | undefined) =>
	`${label} moved to ${stage?.label ?? 'the new column'}.`;
