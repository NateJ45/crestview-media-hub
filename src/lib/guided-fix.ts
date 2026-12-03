// Guided fixes (docs/DESIGN.md "Guided fixes"): a help card worked through one step at a time.
// Pure, so the step order and the two endings are tested without a browser. The steps are the
// card's own `tries`, in their order: nothing here makes up a step.
import type { PanicOutcome } from './panic.js';
import type { UsageKey } from './order-use.js';

/** Where a walk-through is: on a step (0-based), or at one of the two endings. */
export interface Walk {
	/** The step on screen, or the last one tried at an ending. */
	step: number;
	/** null while working through; 'fixed' after "Fixed it"; 'grab' when the steps ran out. */
	end: null | 'fixed' | 'grab';
}

/** The first step, or a later one the link asked for (1-based, as in `?step=`). */
export function startWalk(total: number, from?: number | null): Walk {
	const at = Number.isInteger(from) && (from as number) >= 1 ? (from as number) - 1 : 0;
	return { step: Math.min(at, Math.max(total - 1, 0)), end: null };
}

/** "Fixed it": the calm ending, remembering which step did it. */
export function fixedIt(w: Walk): Walk {
	return w.end ? w : { step: w.step, end: 'fixed' };
}

/** "Still broken, next step": the next step, or "Grab a coordinator" after the last. */
export function nextStep(w: Walk, total: number): Walk {
	if (w.end) return w;
	if (w.step + 1 < total) return { step: w.step + 1, end: null };
	return { step: w.step, end: 'grab' };
}

/**
 * Back is always there. From an ending it returns to the step it came from; from a step to the
 * one before; from the first step it returns null, meaning leave for the whole card.
 */
export function backStep(w: Walk): Walk | null {
	if (w.end) return { step: w.step, end: null };
	if (w.step > 0) return { step: w.step - 1, end: null };
	return null;
}

/** Whether the next press on "Still broken" is the last one (its words change). */
export const onLastStep = (w: Walk, total: number) => !w.end && w.step + 1 >= total;

/** What "Tell the coordinators" sends to /my/help/report (the same fault as the cards log). */
export function walkOutcome(card: string, w: Walk): PanicOutcome | null {
	if (!w.end) return null;
	return { card, step: w.step + 1, fixed: w.end === 'fixed', stopping: false };
}

/** The counter for an ending: counts only, never who (usage_counts). */
export function walkKey(w: Walk): UsageKey | null {
	return w.end === 'fixed' ? 'walk.fixed' : w.end === 'grab' ? 'walk.grab' : null;
}
