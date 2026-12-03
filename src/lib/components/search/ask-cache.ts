// One answer per question per tab: the palette and the results page share it, so opening
// "See all results" after an answer in the palette does not ask (and count) again. Memory
// only, never storage: a reload or sign out forgets it.
import type { AskAnswer } from '#lib/server/search/ai/ask.js';

const KEEP = 20;
const answers = new Map<string, Promise<AskAnswer>>();

export function askOnce(q: string): Promise<AskAnswer> {
	const key = q.trim().toLowerCase().replace(/\s+/g, ' ');
	const known = answers.get(key);
	if (known) return known;
	const asked = fetch('/search.json/ask', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ q })
	}).then(async (res) => {
		if (!res.ok) throw new Error('no answer');
		return (await res.json()) as AskAnswer;
	});
	answers.set(key, asked);
	// A failure is not kept: the next try asks again.
	asked.catch(() => answers.delete(key));
	while (answers.size > KEEP) answers.delete(answers.keys().next().value as string);
	return asked;
}
