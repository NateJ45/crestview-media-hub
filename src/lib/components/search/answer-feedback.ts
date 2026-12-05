// "Did this help?" from the answer card, posted as words only (server: search/ask-feedback.ts).
// How many people asked is counted on the server, never by this browser.
export type AskVote = 'up' | 'down' | 'none' | 'tell';

const sent = new Set<string>();

/** Send one vote, once per question and vote in this tab. */
export function sendVote(q: string, vote: AskVote, guide?: string): void {
	const key = `${vote}:${q.trim().toLowerCase()}`;
	if (sent.has(key)) return;
	sent.add(key);
	fetch('/search.json/ask/feedback', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ q, vote, guide }),
		keepalive: true
	}).catch(() => {});
}
