// One way to enhance a form (docs/DESIGN.md "Feedback"): `use:busyEnhance={{ busy: (b) => (saving = b) }}`
// on a `<form method="POST">`, and `busy={saving}` on its submit Button. It wraps SvelteKit's
// `enhance`, so the form still works without scripts and the page's `form` prop (per-field
// problems) updates as before. While the post is out a second submit is dropped. With
// `toast: true` the action's own words come back as a toast: `message` on success, `message`
// or `problem` (when it is words) on a refusal; `success` gives words for an action that
// returns none. Network failures become an error toast instead of the error page.
import { enhance, type ActionResult, type SubmitFunction } from '$app/forms';
import { toast } from '#lib/toast.svelte.js';

export interface BusyEnhanceOptions {
	/** Told true when the post goes out and false when the answer is shown. */
	busy?: (on: boolean) => void;
	/** Show the action's words as a toast. */
	toast?: boolean;
	/** Toast words for a success that carries no `message` (or a redirect). */
	success?: string;
	/** false keeps typed values after a success (SvelteKit resets the form by default). */
	reset?: boolean;
	/** Runs before the post; call `cancel()` to stop it. */
	before?: (input: Parameters<SubmitFunction>[0]) => void;
	/** Sees every result after the page has been updated. */
	after?: (result: ActionResult) => void;
}

export const NETWORK_WORDS =
	'Could not reach the hub, so nothing was saved. Check your connection.';

/** The words a result should toast, and in which tone; null when there is nothing to say. */
export function toastFor(
	result: ActionResult,
	success?: string
): { message: string; tone: 'ok' | 'error' } | null {
	const words = (v: unknown) => (typeof v === 'string' && v.trim() ? v : undefined);
	if (result.type === 'success') {
		const m = words(result.data?.message) ?? success;
		return m ? { message: m, tone: 'ok' } : null;
	}
	if (result.type === 'redirect') return success ? { message: success, tone: 'ok' } : null;
	if (result.type === 'failure') {
		const m = words(result.data?.message) ?? words(result.data?.problem);
		return m ? { message: m, tone: 'error' } : null;
	}
	return { message: words(result.error?.message) ?? NETWORK_WORDS, tone: 'error' };
}

/** A Svelte action: `use:busyEnhance={opts}`. */
export function busyEnhance(node: HTMLFormElement, initial: BusyEnhanceOptions = {}) {
	let opts = initial;
	let inFlight = false;
	const e = enhance(node, (input) => {
		if (inFlight) return input.cancel();
		let stopped = false;
		opts.before?.({
			...input,
			cancel: () => {
				stopped = true;
				input.cancel();
			}
		});
		if (stopped) return;
		inFlight = true;
		opts.busy?.(true);
		return async ({ result, update }) => {
			try {
				// A failed fetch (no status, no location) would draw the error page; with toasts
				// on, say it in a toast and leave the page as it is.
				const offline = result.type === 'error' && !result.status && !result.location;
				if (!(opts.toast && offline)) await update({ reset: opts.reset ?? true });
				if (opts.toast) {
					const t = toastFor(result, opts.success);
					if (t) toast.show(t);
				}
				opts.after?.(result);
			} finally {
				inFlight = false;
				opts.busy?.(false);
			}
		};
	});
	return {
		update(next: BusyEnhanceOptions = {}) {
			opts = next;
		},
		destroy: e.destroy
	};
}
