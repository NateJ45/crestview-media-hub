// What the Suggestions panel reads and posts (docs/REFERENCE.md "Draft rota helper"). One read when
// the panel opens, and `suggestAccept` on `/my/schedule` for the names the person accepts, at most
// `MOST_PICKS` a post, so more go in several. Nothing here writes anything itself.
import { deserialize, type ActionResult } from '$app/forms';
import { reloadPage } from '#lib/reload.js';
import { SLOW_WORDS, SlowError } from '#lib/time-limit.js';
import type { DraftDay } from '#lib/server/rota-draft.js';

export interface SuggestData {
	helper: { weeks: number; days: DraftDay[]; open: number; suggested: number };
	canAccept: boolean;
}
export type SuggestSlot = DraftDay['slots'][number];

/** The most one post accepts (the same number as the server's `MOST_PICKS`). */
export const MOST_PICKS = 12;

export const slotKey = (s: SuggestSlot) => `${s.serviceId}:${s.slot}`;
export const pickValue = (s: SuggestSlot) => `${s.serviceId}|${s.slot}|${s.pick?.name}`;

export async function readSuggestions(weeks: number): Promise<SuggestData | null> {
	try {
		const res = await fetch(`/my/schedule/suggest?weeks=${weeks}`);
		return res.ok ? ((await res.json()) as SuggestData) : null;
	} catch {
		return null;
	}
}

export interface AcceptResult {
	/** `serviceId:slot` of each job that went in. */
	filled: string[];
	/** The server's words for the first batch that had something to say. */
	message: string;
	/** Every batch went through without a problem. */
	ok: boolean;
}

const NETWORK = 'Could not reach the hub, so nothing more was saved. Check your connection.';

/** Accepts the picks in posts of `MOST_PICKS`, stopping after a post that put nobody in. */
export async function acceptSuggestions(values: string[]): Promise<AcceptResult> {
	const filled: string[] = [];
	const said: string[] = [];
	let ok = true;
	for (let i = 0; i < values.length; i += MOST_PICKS) {
		const body = new FormData();
		for (const v of values.slice(i, i + MOST_PICKS)) body.append('pick', v);
		let result: ActionResult;
		try {
			const res = await fetch('/my/schedule?/suggestAccept', {
				method: 'POST',
				body,
				headers: { accept: 'application/json', 'x-sveltekit-action': 'true' }
			});
			result = deserialize(await res.text());
		} catch (e) {
			said.push(e instanceof SlowError ? SLOW_WORDS : NETWORK);
			ok = false;
			break;
		}
		const data =
			(result.type === 'success' || result.type === 'failure' ? result.data : null) ?? {};
		const got = Array.isArray(data.filled) ? (data.filled as string[]) : [];
		filled.push(...got);
		if (typeof data.message === 'string' && data.message) said.push(data.message);
		if (result.type !== 'success') ok = false;
		if (!got.length) break;
	}
	if (filled.length) await reloadPage();
	return {
		filled,
		ok,
		message: ok
			? values.length === 1
				? (said[0] ?? '')
				: `${filled.length} of ${values.length} saved to the rota.`
			: said.slice(0, 2).join(' ') || 'That did not go through.'
	};
}
