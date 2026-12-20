// Lengths in an order of service, typed as minutes and kept as seconds. Pure, on its own so the
// usual order's rules and the week's order share it.

/** Two hours: the longest one item can be. */
export const LENGTH_MAX = 7200;

/**
 * A length as people type it, to seconds: "4" or "4.5" minutes, "4:30", or "" for none. Null
 * when it cannot be read or is over two hours.
 */
export function parseLength(words: string): number | null {
	const w = words.trim().replace(/\s*(min|mins|minutes|m)$/i, '');
	if (w === '') return 0;
	let secs: number;
	const clock = /^(\d{1,3}):([0-5]\d)$/.exec(w);
	if (clock) secs = Number(clock[1]) * 60 + Number(clock[2]);
	else if (/^\d{1,3}([.,]\d+)?$/.test(w)) secs = Math.round(Number(w.replace(',', '.')) * 60);
	else return null;
	return secs <= LENGTH_MAX ? secs : null;
}

/** Seconds as the length column shows them: "4:30", "25:00"; '' for none. */
export function lengthWords(secs: number): string {
	if (!secs) return '';
	const m = Math.floor(secs / 60);
	const s = secs % 60;
	return `${m}:${String(s).padStart(2, '0')}`;
}
