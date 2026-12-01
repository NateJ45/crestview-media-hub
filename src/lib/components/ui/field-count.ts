// The character counter's words for Field: calm all the way to the limit, never red before it.

export type CountLevel = 'ok' | 'near' | 'full' | 'over';

export interface Counter {
	level: CountLevel;
	text: string;
}

/** "142 of 400"; from 90% "385 of 400, nearly full"; at the limit "400 of 400, that is the most";
 *  over it (only when the limit is not enforced) "420 of 400, 20 too many". */
export function counterFor(used: number, limit: number): Counter {
	if (used > limit) return { level: 'over', text: `${used} of ${limit}, ${used - limit} too many` };
	if (used === limit) return { level: 'full', text: `${used} of ${limit}, that is the most` };
	if (used >= limit * 0.9) return { level: 'near', text: `${used} of ${limit}, nearly full` };
	return { level: 'ok', text: `${used} of ${limit}` };
}
