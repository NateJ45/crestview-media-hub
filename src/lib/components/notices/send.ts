// Post a form action from a notification (the bell and the inbox) and reload the data. The
// actions are the ones the pages already use: nothing is decided here.
import { deserialize } from '$app/forms';
import { invalidateAll } from '$app/navigation';
import { NETWORK_WORDS } from '#lib/forms/enhance.js';
import { toast } from '#lib/toast.svelte.js';
import type { NoticeAction } from '#lib/notices.js';

/** The existing action each one-tap button calls, and what it sends. */
export function actionRequest(
	a: NoticeAction,
	answer: 'yes' | 'no' = 'yes'
): { url: string; fields: Record<string, string> } {
	if (a.type === 'confirm') return { url: '/my?/confirm', fields: { id: a.serviceId } };
	if (a.type === 'cover') return { url: '/my?/answer', fields: { request: a.requestId, answer } };
	if (a.type === 'swap') return { url: '/my/swap?/answer', fields: { swap: a.swapId, answer } };
	return { url: '/my/for-you?/rsvp', fields: { meeting: a.meeting, answer } };
}

export async function postQuietly(url: string, fields: Record<string, string | string[]>) {
	const body = new FormData();
	for (const [k, v] of Object.entries(fields))
		for (const one of Array.isArray(v) ? v : [v]) body.append(k, one);
	const res = await fetch(url, {
		method: 'POST',
		body,
		headers: { accept: 'application/json', 'x-sveltekit-action': 'true' }
	});
	return deserialize(await res.text());
}

/** Do the one-tap action, say what happened, and reload. */
export async function runAction(a: NoticeAction, answer: 'yes' | 'no' = 'yes'): Promise<void> {
	const { url, fields } = actionRequest(a, answer);
	try {
		const result = await postQuietly(url, fields);
		const data = (result.type === 'success' || result.type === 'failure' ? result.data : null) as {
			message?: string;
		} | null;
		toast.show({
			message: data?.message ?? (result.type === 'success' ? 'Saved.' : 'That did not save.'),
			tone: result.type === 'success' ? 'ok' : 'error'
		});
		await invalidateAll();
	} catch {
		toast.show({ message: NETWORK_WORDS, tone: 'error' });
	}
}
