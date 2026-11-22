// The segmented meter's maths (SegMeter, booth piece E). Pure, so it is tested without a page.

/** Above this many steps the meter draws a plain bar: segments would get too thin to read. */
export const MAX_SEGMENTS = 24;

/** One entry per step, true when lit; [] when there are too many steps for segments. */
export function segments(value: number, max: number): boolean[] {
	if (max <= 0 || max > MAX_SEGMENTS) return [];
	const lit = Math.max(0, Math.min(Math.floor(value), max));
	return Array.from({ length: max }, (_, i) => i < lit);
}
