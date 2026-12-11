// Every post answers within 100ms (docs/DESIGN.md "Feedback", "Pending posts"). `busyEnhance`
// forms drive `Button busy` themselves; any other POST form (a plain `use:enhance`, or no script
// at all) is caught here, once, in AppShell: the button that sent it shows Button's spinner (or,
// for a hand-drawn button, `aria-busy` and a progress cursor from app.css) until the page's
// answer lands. Nothing is disabled: a disabled submitter would drop its own name and value from
// a post without script. Tested in pending.spec.ts.
import { SvelteSet } from 'svelte/reactivity';

/** The buttons whose post is out. Button reads it (`formPending.has(el)`). */
export const formPending = new SvelteSet<Element>();

/** Longest a mark stays, if no answer ever arrives (an action that never re-renders). */
export const PENDING_MAX = 15_000;

/** Forms that show their own busy state carry this attribute (`busyEnhance` sets it). */
export const OWN_BUSY = 'data-own-busy';

/** Does this submit get a pending mark? A POST form that does not draw its own. */
export function marksPending(form: HTMLFormElement | null, submitter: Element | null): boolean {
	if (!form || !submitter) return false;
	if ((form.getAttribute('method') ?? 'get').toLowerCase() !== 'post') return false;
	if (form.hasAttribute(OWN_BUSY) || submitter.hasAttribute('aria-busy')) return false;
	return true;
}

let timer: ReturnType<typeof setTimeout> | undefined;

/** Clear every mark: the page's answer has landed (AppShell calls it when `page` changes). */
export function settlePending(): void {
	if (timer) clearTimeout(timer);
	timer = undefined;
	for (const el of formPending) {
		el.removeAttribute('aria-busy');
		el.removeAttribute('data-pending');
	}
	formPending.clear();
}

/** Listen for submits under `root`; returns the cleanup. */
export function watchSubmits(root: Document | HTMLElement): () => void {
	const onSubmit = (e: Event) => {
		const ev = e as SubmitEvent;
		const form = ev.target instanceof HTMLFormElement ? ev.target : null;
		const by =
			ev.submitter ?? form?.querySelector('button[type="submit"], button:not([type])') ?? null;
		if (!marksPending(form, by) || !by) return;
		by.setAttribute('aria-busy', 'true');
		by.setAttribute('data-pending', '');
		formPending.add(by);
		if (timer) clearTimeout(timer);
		timer = setTimeout(settlePending, PENDING_MAX);
	};
	root.addEventListener('submit', onSubmit);
	return () => {
		root.removeEventListener('submit', onSubmit);
		settlePending();
	};
}
