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
	if (a.type === 'shoot-ask')
		return { url: '/my/shoots?/answerAsk', fields: { ask: a.askId, answer } };
	if (a.type === 'order-seen')
		return {
			url: `/my/schedule/${a.date}?/orderSeen`,
			fields: { alert: String(a.alertId), change: String(a.change) }
		};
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

/** One button only: there is no "no" to give from here. */
export const oneAnswer = (a: NoticeAction) => a.type === 'confirm' || a.type === 'order-seen';

/** The words on a notice's two buttons (and its menu), one place for every kind. */
export const yesWords = (a: NoticeAction) =>
	a.type === 'order-seen'
		? 'Seen it'
		: a.type === 'cover' || a.type === 'shoot-ask'
			? 'Yes, I can'
			: a.type === 'swap'
				? 'Yes, swap'
				: "I'll be there";
export const noWords = (a: NoticeAction) =>
	a.type === 'cover' || a.type === 'swap' || a.type === 'shoot-ask' ? 'No' : "Can't";

/** What the row shows for a few seconds after a one-tap answer went through. */
export function answeredWords(a: NoticeAction, answer: 'yes' | 'no'): string {
	if (a.type === 'confirm') return "You said you'll be there";
	if (a.type === 'order-seen') return 'You have seen it';
	return answer === 'yes' ? 'You said yes' : 'You said no';
}

/**
 * Do the one-tap action, say what happened, and reload. `onanswered` runs after the answer
 * went through and before the reload, so a list can hold the row in place for a moment.
 * Only "I'll be there" offers Undo (it is a D1 row, nothing else heard about it): a yes to a
 * cover ask or a swap writes the Sheet, so it never does.
 */
export async function runAction(
	a: NoticeAction,
	answer: 'yes' | 'no' = 'yes',
	onanswered?: (words: string) => void
): Promise<void> {
	const { url, fields } = actionRequest(a, answer);
	try {
		const result = await postQuietly(url, fields);
		const data = (result.type === 'success' || result.type === 'failure' ? result.data : null) as {
			message?: string;
		} | null;
		const ok = result.type === 'success';
		toast.show({
			message: data?.message ?? (ok ? 'Saved.' : 'That did not save.'),
			tone: ok ? 'ok' : 'error',
			undo:
				ok && a.type === 'confirm'
					? async () => {
							const back = await postQuietly('/my?/unconfirm', { id: a.serviceId });
							if (back.type !== 'success') throw new Error('That could not be undone.');
							await invalidateAll();
						}
					: undefined
		});
		if (ok) onanswered?.(answeredWords(a, answer));
		await invalidateAll();
	} catch {
		toast.show({ message: NETWORK_WORDS, tone: 'error' });
	}
}
