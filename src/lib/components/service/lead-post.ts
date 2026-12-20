// Post one of the leader actions from code and say how it went (docs/SERVICE-PAGE-PLAN.md section
// 5). The page's own load reruns on success so the rows show what the hub now holds. A refusal comes
// back in the server's words and changes nothing on the page. Nothing here writes anything itself.
import { deserialize, type ActionResult } from '$app/forms';
import { goto, invalidateAll } from '$app/navigation';

export interface LeadResult {
	ok: boolean;
	message: string;
	data: Record<string, unknown>;
}

const NETWORK = 'Could not reach the hub, so nothing was saved. Check your connection.';

export async function postLead(
	name: string,
	fields: Record<string, string>,
	/** The service page's address (Many weeks posts to a date's page from the rota); default: this page. */
	path: string = location.pathname,
	/** A question that changes nothing leaves the page as it is. */
	reload = true
): Promise<LeadResult> {
	const body = new FormData();
	for (const [k, v] of Object.entries(fields)) body.set(k, v);
	let result: ActionResult;
	try {
		const res = await fetch(`${path}?/${name}`, {
			method: 'POST',
			body,
			headers: { accept: 'application/json', 'x-sveltekit-action': 'true' }
		});
		result = deserialize(await res.text());
	} catch {
		return { ok: false, message: NETWORK, data: {} };
	}
	if (result.type === 'redirect') {
		await goto(result.location);
		return { ok: true, message: '', data: {} };
	}
	const data = (result.type === 'success' || result.type === 'failure' ? result.data : null) ?? {};
	const words = typeof data.message === 'string' ? data.message : '';
	if (result.type === 'success') {
		if (reload) await invalidateAll();
		return { ok: true, message: words, data };
	}
	return {
		ok: false,
		message: words || 'That did not go through. Please try again.',
		data
	};
}
