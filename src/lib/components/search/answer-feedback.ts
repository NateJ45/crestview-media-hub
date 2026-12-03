// "Did this help?" from the answer card, posted as words only (server: search/ask-feedback.ts).
// "first" is this device's own note that it has not reported these words in two weeks, kept
// here in local storage and never sent with anything about the person (as misses do).
import { normalise } from '#lib/search/text.js';

export type AskVote = 'up' | 'down' | 'none' | 'tell';

const SEEN_KEY = 'cv-ask-reported';
const TWO_WEEKS = 14 * 86_400_000;
const sent = new Set<string>();

function firstReport(q: string): boolean {
	try {
		const seen = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '{}') as Record<string, number>;
		const now = Date.now();
		for (const [k, at] of Object.entries(seen)) if (now - at > TWO_WEEKS) delete seen[k];
		const key = normalise(q);
		const first = !!key && !seen[key];
		if (first) seen[key] = now;
		localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
		return first;
	} catch {
		return false;
	}
}

/** Send one vote, once per question and vote in this tab. A "yes" never counts a device. */
export function sendVote(q: string, vote: AskVote, guide?: string): void {
	const key = `${vote}:${q.trim().toLowerCase()}`;
	if (sent.has(key)) return;
	sent.add(key);
	const first = vote === 'up' ? false : firstReport(q);
	fetch('/search.json/ask/feedback', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ q, vote, first, guide }),
		keepalive: true
	}).catch(() => {});
}
