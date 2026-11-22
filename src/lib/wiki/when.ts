/**
 * Fit a time phrase from `fmtAgo` into the middle of a sentence: "Just now" becomes "just now",
 * "3 hours ago" stays, and a date like "Nov 21, 2:05 PM" becomes "on Nov 21, 2:05 PM".
 */
export function inSentence(phrase: string): string {
	if (!phrase) return '';
	if (/^[A-Z][a-z]{2} \d/.test(phrase)) return `on ${phrase}`;
	return phrase.charAt(0).toLowerCase() + phrase.slice(1);
}
