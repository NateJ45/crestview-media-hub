// Asking the server as someone types: debounced, the last request cancelled, and a clear
// "slow" state (no signal or no answer in time) so the palette can fall back to the saved
// list. Also the counts-only logging of what was searched and opened.
import type { QueryResponse } from '#lib/search/kinds.js';

export const DEBOUNCE_MS = 120;
export const TIMEOUT_MS = 2500;

export function createServerSearch() {
	const state = $state<{ result: QueryResponse | null; busy: boolean; failed: boolean }>({
		result: null,
		busy: false,
		failed: false
	});
	let timer: ReturnType<typeof setTimeout> | undefined;
	let current: AbortController | undefined;

	function ask(q: string) {
		clearTimeout(timer);
		current?.abort();
		if (q.length < 2) {
			state.result = null;
			state.busy = false;
			state.failed = false;
			return;
		}
		state.busy = true;
		timer = setTimeout(async () => {
			const mine = (current = new AbortController());
			const giveUp = setTimeout(() => mine.abort('slow'), TIMEOUT_MS);
			try {
				const res = await fetch(`/search.json/q?q=${encodeURIComponent(q)}`, {
					credentials: 'same-origin',
					signal: mine.signal
				});
				if (!res.ok || res.headers.get('x-cv-offline') === '1') throw new Error('no answer');
				const body = (await res.json()) as QueryResponse;
				if (mine !== current) return;
				state.result = body;
				state.failed = false;
				state.busy = false;
			} catch {
				// A newer keystroke cancelled this one: nothing to say.
				if (mine !== current || (mine.signal.aborted && mine.signal.reason !== 'slow')) return;
				state.result = null;
				state.failed = true;
				state.busy = false;
			} finally {
				clearTimeout(giveUp);
			}
		}, DEBOUNCE_MS);
	}

	return { state, ask };
}

const post = (url: string, body: unknown) =>
	void fetch(url, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(body),
		keepalive: true
	}).catch(() => {});

export function createSearchLog() {
	const sent = new Set<string>();
	return {
		/** A search that found nothing. */
		miss(q: string) {
			const key = `miss:${q.toLowerCase()}`;
			if (sent.has(key)) return;
			sent.add(key);
			post('/search.json/miss', { q });
		},
		/** A search that found something, once it is over; `opened` is the row followed. */
		found(q: string, opened?: string) {
			const key = `found:${q.toLowerCase()}`;
			if (q.length < 3 || sent.has(key)) return;
			sent.add(key);
			post('/search.json/log', { q, opened });
		}
	};
}
