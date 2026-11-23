// Posts a board move to a SvelteKit form action and turns a refusal into a thrown Error with
// the action's own words, which is what StageBoard's `onmove` expects.
import { deserialize } from '$app/forms';

export async function postMove(action: string, fields: Record<string, string>): Promise<void> {
	const body = new FormData();
	for (const [k, v] of Object.entries(fields)) body.set(k, v);
	let res: Response;
	try {
		res = await fetch(action, {
			method: 'POST',
			body,
			headers: { 'x-sveltekit-action': 'true' }
		});
	} catch {
		throw new Error('Could not reach the hub, so nothing was saved. Check your connection.');
	}
	let result;
	try {
		result = deserialize(await res.text());
	} catch {
		throw new Error('Something went wrong, so nothing was saved. Please try again.');
	}
	if (result.type === 'success') return;
	const data = (result.type === 'failure' ? result.data : undefined) as
		{ message?: string } | undefined;
	throw new Error(data?.message ?? 'That did not save, so the card is back where it was.');
}
