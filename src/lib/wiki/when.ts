/**
 * Fit a time phrase from `fmtAgo` into the middle of a sentence: "Just now" becomes "just now",
 * "3 hours ago" stays, and a date like "Nov 21, 2:05 PM" becomes "on Nov 21, 2:05 PM".
 */
export function inSentence(phrase: string): string {
	if (!phrase) return '';
	if (/^[A-Z][a-z]{2} \d/.test(phrase)) return `on ${phrase}`;
	return phrase.charAt(0).toLowerCase() + phrase.slice(1);
}

/** A date in church time (New York) in words: "November 21, 2026". */
export function churchDate(iso: string): string {
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return '';
	return d.toLocaleDateString('en-US', {
		timeZone: 'America/New_York',
		month: 'long',
		day: 'numeric',
		year: 'numeric'
	});
}

/** Who saved a version, in words. The first seed is "Import", which nobody calls themselves. */
export function savedBy(name: string): string {
	return !name || name === 'Import' ? 'Added when the guides were first brought in' : `By ${name}`;
}
