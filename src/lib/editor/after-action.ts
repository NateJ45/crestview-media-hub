// What every content editor does after an action comes back (save, publish, restore, archive,
// unarchive): reload the data, let the screen take the fresh values, apply the result to the
// page's `form`, and confirm with a toast (docs/DESIGN.md "One overlay at a time": toasts go
// through the store only). A refusal keeps the screen's inline Notice and says nothing more;
// only a lost connection also toasts, because there is nothing inline to read.
//
//   const submit: SubmitFunction = () => {
//     submitting = true;
//     return async ({ result, update }) => {
//       submitting = false;
//       const ok = await afterAction({
//         result,
//         update,
//         refresh: () => invalidateAll(),
//         onSuccess: (d) => { /* reset editable values from the fresh `data`, base = d.updatedAt */ }
//       });
//       if (!ok) saveOpen = result.type === 'failure' && !!problem('note');
//     };
//   };
import type { ActionResult } from '$app/forms';
import { NETWORK_WORDS } from '#lib/forms/enhance.js';
import { toast as appToast, type ToastInput } from '#lib/toast.svelte.js';

export interface AfterActionInput {
	result: ActionResult;
	/** The `update` SvelteKit hands the enhance callback. */
	update: (options?: { reset?: boolean; invalidateAll?: boolean }) => Promise<void>;
	/** Reload the page data: `() => invalidateAll()`. */
	refresh: () => Promise<unknown>;
	/** Runs on a success once the fresh data is in; reset editable values and `base` here. */
	onSuccess?: (data: Record<string, unknown>) => void;
	/** Toast words; the action's own `message` when left out. */
	toastText?: string;
	/** Where the toast goes (the app store; a test passes its own). */
	toaster?: { show(input: ToastInput): unknown };
}

const words = (v: unknown) => (typeof v === 'string' && v.trim() ? v : undefined);

/** Returns true when the action succeeded. */
export async function afterAction({
	result,
	update,
	refresh,
	onSuccess,
	toastText,
	toaster = appToast
}: AfterActionInput): Promise<boolean> {
	if (result.type === 'success' || result.type === 'redirect') {
		await refresh();
		const data = (result.type === 'success' ? (result.data ?? {}) : {}) as Record<string, unknown>;
		onSuccess?.(data);
		// The result is applied without a second reload: the data is already fresh.
		await update({ reset: false, invalidateAll: false });
		const message = toastText ?? words(data.message);
		if (message) toaster.show({ message, tone: 'ok' });
		return true;
	}
	await update({ reset: false });
	if (result.type === 'error') {
		toaster.show({ message: words(result.error?.message) ?? NETWORK_WORDS, tone: 'error' });
	}
	return false;
}

/** "Saved 5 minutes ago by Sam": the bar's line, from fmtAgo's phrase ("5 minutes ago"). */
export function savedLine(ago: string, by: string): string {
	if (!ago) return '';
	const mid = /^[A-Z][a-z]{2} \d/.test(ago)
		? `on ${ago}`
		: ago.charAt(0).toLowerCase() + ago.slice(1);
	return `Saved ${mid}${by ? ` by ${by}` : ''}`;
}
