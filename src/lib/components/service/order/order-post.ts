// Posts one of the order's actions to a date's service page and gives back the raw answer, so the
// editor can tell a stale save from a refusal. The address is always the date's own: an order can
// be saved after the person has moved to another page.
import { deserialize, type ActionResult } from '$app/forms';
import { lostWords } from '#lib/forms/enhance.js';
import { SLOW_WORDS } from '#lib/time-limit.js';

export async function postOrder(
	name: string,
	fields: { date: string; serviceId: string; service: string } & Record<string, string | number>
): Promise<ActionResult> {
	const body = new FormData();
	for (const [k, v] of Object.entries(fields)) body.set(k, String(v));
	try {
		const res = await fetch(`/my/schedule/${fields.date}?/${name}`, {
			method: 'POST',
			body,
			headers: { accept: 'application/json', 'x-sveltekit-action': 'true' }
		});
		return deserialize(await res.text());
	} catch (error) {
		return { type: 'error', status: 0, error: { status: 0, message: lostWords(error) } };
	}
}

/** Why a post did not go through: the hub's own words, or that it never answered (and may have gone
 *  through, so nobody is told to simply press again), else `fallback`. */
export function whyNot(r: ActionResult, fallback = 'That did not work. Try again.'): string {
	if (r.type === 'failure' && typeof r.data?.message === 'string' && r.data.message)
		return r.data.message;
	if (r.type === 'error' && r.status === 0) return String(r.error?.message || fallback);
	return fallback;
}

/** The wait ran out: the post may have gone through. */
export const wasSlow = (r: ActionResult): boolean =>
	r.type === 'error' && r.status === 0 && r.error?.message === SLOW_WORDS;
