// Posts one of the order's actions to a date's service page and gives back the raw answer, so the
// editor can tell a stale save from a refusal. The address is always the date's own: an order can
// be saved after the person has moved to another page.
import { deserialize, type ActionResult } from '$app/forms';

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
		return { type: 'error', status: 0, error: { status: 0, message: String(error) } };
	}
}
