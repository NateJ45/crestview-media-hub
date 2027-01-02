// One way to enhance a form (docs/DESIGN.md "Feedback"): `use:busyEnhance={{ busy: (b) => (saving = b) }}`
// on a `<form method="POST">`, and `busy={saving}` on its submit Button. It wraps SvelteKit's
// `enhance`, so the form still works without scripts and the page's `form` prop (per-field
// problems) updates as before. While the post is out a second submit is dropped. With
// `toast: true` the action's own words come back as a toast: `message` on success, `message`
// or `problem` (when it is words) on a refusal; `success` gives words for an action that
// returns none. Network failures become an error toast instead of the error page.
// `update: false` is for a component that draws its own answer (CoverAsks, the "can't make it"
// form): the page's `form` is left alone and a success only reloads the data.
// `optimistic` is for actions that only write D1 (never a Sheet write): it changes the page
// before the post goes out and returns a function that puts it back. A refusal or a lost
// connection runs that function and says why in an error toast; a success reloads the data.
// `offline: true` (with `optimistic`) is for a post that only sets a tick or mark to a value: when
// it cannot reach the hub it is kept on the phone (forms/outbox.ts) and sent when the signal is
// back, and the change stays on screen with a "Saved on this phone" toast instead of going back.
// `postAction` runs an action from code, for an Undo in a toast.
// A save leaves the keyboard where it was (`keep-focus.ts`), never at the top of the page.
import { deserialize, enhance, type ActionResult, type SubmitFunction } from '$app/forms';
import { reloadPage } from '#lib/reload.js';
import {
	SLOW_WORDS,
	SlowError,
	UPLOAD_LIMIT_MS,
	WRITE_LIMIT_MS,
	carriesFile
} from '#lib/time-limit.js';
import { toast } from '#lib/toast.svelte.js';
import { showFirstProblem } from './first-problem.js';
import { giveBack, keyboardPlace } from './keep-focus.js';
import { OWN_BUSY } from './pending.svelte.js';
import { addParcel, fieldsOf, loadOutbox, saveOutbox } from './outbox.js';
import { viewerMark } from '#lib/instant.js';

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
	/** false: do not apply the result to the page (`form`); a success only reloads the data. */
	update?: boolean;
	/** D1-only actions: change the page now, return a function that puts it back on a refusal. */
	optimistic?: (input: Parameters<SubmitFunction>[0]) => (() => void) | void;
	/** With `optimistic`: a post that sets a tick to a value is kept on the phone when there is no
	 *  signal, and sent once it is back (forms/outbox.ts). Never for anything else. */
	offline?: boolean;
}

export const KEPT_WORDS = "Saved on this phone. It will be sent when you're back online.";

/** Keep a post that could not reach the hub; false when it cannot be kept (files, nobody known). */
export function keepForLater(action: URL, form: FormData, store?: Storage): boolean {
	const owner = viewerMark();
	const fields = fieldsOf(form);
	if (!owner || !fields) return false;
	const s = store ?? (typeof localStorage === 'undefined' ? undefined : localStorage);
	if (!s) return false;
	const at = Date.now();
	saveOutbox(
		s,
		addParcel(loadOutbox(s, at), { action: action.pathname + action.search, fields, owner, at })
	);
	return true;
}

export const NETWORK_WORDS =
	'Could not reach the hub, so nothing was saved. Check your connection.';

/** The words for a post that threw: it ran out of time (and may have been saved), or never got there. */
export const lostWords = (e: unknown): string =>
	e instanceof SlowError ? SLOW_WORDS : NETWORK_WORDS;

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

export const ROLLBACK_WORDS = 'That did not save, so it is back as it was. Please try again.';

/** The error words for an optimistic change that has to be put back; null when it stands. */
export function rollbackWords(result: ActionResult): string | null {
	if (result.type === 'success' || result.type === 'redirect') return null;
	// A thrown or lost post carries no words of ours ("Internal Error"): say it plainly.
	if (result.type === 'error') return result.status ? ROLLBACK_WORDS : NETWORK_WORDS;
	return toastFor(result)?.message ?? ROLLBACK_WORDS;
}

/** A Svelte action: `use:busyEnhance={opts}`. */
export function busyEnhance(node: HTMLFormElement, initial: BusyEnhanceOptions = {}) {
	let opts = initial;
	// Its own Button busy shows the post is out: AppShell's watchSubmits leaves it alone.
	node.setAttribute?.(OWN_BUSY, '');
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
		const place = keyboardPlace(node, input.submitter);
		opts.busy?.(true);
		const putBack = opts.optimistic?.(input) ?? undefined;
		const { action, formData } = input;
		// SvelteKit turns a post that threw into its own error, so a wait that ran out (time-limit.ts) is
		// told from a lost connection by how long it took.
		const sent = Date.now();
		const limit = carriesFile(formData) ? UPLOAD_LIMIT_MS : WRITE_LIMIT_MS;
		return async ({ result, update }) => {
			try {
				// No signal: a tick is kept on the phone and stays on screen (forms/outbox.ts).
				const lost = result.type === 'error' && !result.status;
				const slow = lost && Date.now() - sent >= limit;
				if (putBack && opts.offline && lost && keepForLater(action, formData)) {
					toast.show({ message: KEPT_WORDS, tone: 'info' });
					return;
				}
				if (slow) {
					// Nobody knows if it was saved: say so, and read the page again so it shows which.
					putBack?.();
					toast.show({ message: SLOW_WORDS, tone: 'error' });
					await reloadPage();
					opts.after?.(result);
					return;
				}
				const refused = putBack ? rollbackWords(result) : null;
				if (putBack && refused) {
					// The page already showed the change: put it back, say why, and reload the data in
					// case it changed under us. The toast carries the words, so `form` is left alone.
					putBack();
					toast.show({ message: refused, tone: 'error' });
					if (result.type === 'failure') await reloadPage();
					opts.after?.(result);
					return;
				}
				// A failed fetch (no status, no location) would draw the error page; with toasts
				// on, say it in a toast and leave the page as it is.
				const offline = result.type === 'error' && !result.status && !result.location;
				if (opts.update === false) {
					if (result.type === 'success') await reloadPage();
				} else if (!(opts.toast && offline)) {
					// The answer is in; the page's own reload behind it never holds the button.
					const drawn = update({ reset: opts.reset ?? true });
					if (!(await reloadPage(() => drawn)))
						void drawn.then(
							() => giveBack(place),
							() => {}
						);
				}
				if (opts.toast) {
					const t = toastFor(result, opts.success);
					if (t) toast.show(t);
				}
				if (result.type === 'failure') await showFirstProblem(node);
				opts.after?.(result);
			} finally {
				inFlight = false;
				opts.busy?.(false);
				if (result.type !== 'redirect') void giveBack(place);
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

/**
 * Post a form action from code (an Undo): `await postAction('/my?/unconfirm', { id })`. Reloads
 * the page data on success; throws plain words when the action refuses or the hub cannot be
 * reached, which the toast shows as an error.
 */
export async function postAction(action: string, fields: Record<string, string>): Promise<void> {
	await postSaid(action, fields);
}

const UNDO_REFUSED = 'That could not be undone. Please try again.';

/** The one post behind these: the action's answer, or its refusal thrown in plain words. */
async function sent(action: string, fields: Record<string, string>, otherwise: string) {
	const body = new FormData();
	for (const [k, v] of Object.entries(fields)) body.set(k, v);
	let result: ActionResult;
	try {
		const res = await fetch(action, {
			method: 'POST',
			body,
			headers: { accept: 'application/json', 'x-sveltekit-action': 'true' }
		});
		result = deserialize(await res.text());
	} catch (e) {
		throw new Error(lostWords(e));
	}
	const said = toastFor(result)?.message;
	if (result.type !== 'success' && result.type !== 'redirect') throw new Error(said ?? otherwise);
	return {
		message: said ?? '',
		data: result.type === 'success' ? result.data : undefined,
		to: result.type === 'redirect' ? result.location : ''
	};
}

/**
 * Post a form action and answer with its own message, without reading the page's data again: for a
 * control that has already shown the change (`quickSave`). `otherwise` is said when a refusal
 * brings no words of its own.
 */
export async function sendAction(
	action: string,
	fields: Record<string, string>,
	otherwise = UNDO_REFUSED
): Promise<string> {
	return (await sent(action, fields, otherwise)).message;
}

/** The same for an action that ends on the page it made (a conversation): that page's address. */
export async function sendTo(
	action: string,
	fields: Record<string, string>,
	otherwise: string
): Promise<string> {
	return (await sent(action, fields, otherwise)).to;
}

/** The same, with the action's own message, and what it said became of the people suggested (`picks`). */
export async function postSaid(
	action: string,
	fields: Record<string, string>
): Promise<{ message: string; picks: string }> {
	const { message, data } = await sent(action, fields, UNDO_REFUSED);
	await reloadPage();
	const picks = data?.picks;
	return { message, picks: typeof picks === 'string' ? picks : '' };
}

/**
 * Run a row's own form action from its menu: the same post as its button, and the same toast
 * (the action's own message, else `done`; a refusal in its own words). Reloads the page data.
 */
export async function menuAction(
	action: string,
	fields: Record<string, string>,
	done?: string
): Promise<void> {
	const body = new FormData();
	for (const [k, v] of Object.entries(fields)) body.set(k, v);
	let result: ActionResult;
	try {
		const res = await fetch(action, {
			method: 'POST',
			body,
			headers: { accept: 'application/json', 'x-sveltekit-action': 'true' }
		});
		result = deserialize(await res.text());
	} catch (e) {
		toast.show({ message: lostWords(e), tone: 'error' });
		return;
	}
	if (result.type === 'success' || result.type === 'redirect') await reloadPage();
	const t = toastFor(result, done);
	if (t) toast.show(t);
	else if (result.type === 'failure')
		toast.show({ message: 'That did not work. Please try again.', tone: 'error' });
}
