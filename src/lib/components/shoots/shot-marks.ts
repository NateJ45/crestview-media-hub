// A shot tick shows at once (DESIGN.md "Saves that show at once"): the shot list draws the
// stored ticks with the ones still on their way laid over them ("You" for a tick, gone for an
// untick), so the row and the progress line move before the hub answers.
import type { Overlay } from '#lib/forms/overlay.svelte.js';

type Ticks = Record<string, { who: string; mine: boolean }>;

/** The ticks to draw: `stored` with every pending `prefix + key` in `marks` applied. */
export function shownTicks(stored: Ticks, marks: Overlay<boolean>, prefix = ''): Ticks {
	const out: Ticks = { ...stored };
	for (const [k, on] of Object.entries(marks.pending)) {
		if (!k.startsWith(prefix)) continue;
		const key = k.slice(prefix.length);
		if (on) out[key] = stored[key]?.mine ? stored[key] : { who: 'You', mine: true };
		else delete out[key];
	}
	return out;
}
