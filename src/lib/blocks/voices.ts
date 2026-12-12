// The voices block's limits and the two small rules its renderer needs. The limits are the page
// editor's too (registry.ts), so what a leader may type always fits the layout that draws it.
import type { VoiceItem } from './types';

/** The most quotes one block holds. */
export const VOICES_MAX = 6;
/** The most characters in one quote: about nine lines of the oversized serif on a phone. */
export const QUOTE_MAX = 220;
/** The most characters in the credit under a quote: one line on a phone. */
export const CREDIT_MAX = 60;
/** From this many characters a quote is set one step smaller, so the long ones stay in view. */
export const QUOTE_LONG = 130;

/** The quotes that draw: blank ones dropped, at most `VOICES_MAX`, words and credit trimmed. */
export function voiceItems(items: readonly VoiceItem[]): VoiceItem[] {
	return items
		.map((v) => ({ quote: v.quote.trim(), role: (v.role ?? '').trim() }))
		.filter((v) => v.quote)
		.slice(0, VOICES_MAX);
}

/** The quote `by` places on from `at`, going round: Next on the last one shows the first. */
export function stepVoice(at: number, by: number, count: number): number {
	if (count < 1) return 0;
	return (((at + by) % count) + count) % count;
}
