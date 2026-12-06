// A save keeps you on the view you were on. SvelteKit 3 goes to the address a form posted to
// when it is not the one on screen, and `action="?/save"` drops `?tab=learning`, so every save
// on a tab threw the person back to the first one. This puts the page's view params back onto
// the action just before it is sent. Only params that pick a view: a one-off like `?tell=1`
// (open this sheet) is meant to go.

const VIEW_PARAMS = ['tab', 'view', 'who', 'range', 'when', 'week', 'account', 'area', 'team'];

/** `action` ("?/save&id=3") with the view params of `search` it does not already carry. */
export function withView(action: string, search: string): string {
	if (!action.startsWith('?/')) return action;
	const own = new URLSearchParams(action.slice(1));
	const add = new URLSearchParams();
	for (const [key, value] of new URLSearchParams(search)) {
		if (VIEW_PARAMS.includes(key) && !own.has(key)) add.append(key, value);
	}
	const extra = add.toString();
	return extra ? `${action}&${extra}` : action;
}

/** What the page's markup says, and what we last put there, per element. */
const written = new WeakMap<Element, { base: string; set: string }>();

function rewrite(el: Element, attr: 'action' | 'formaction') {
	const now = el.getAttribute(attr);
	if (now === null) return;
	const last = written.get(el);
	const base = last && last.set === now ? last.base : now;
	const set = withView(base, location.search);
	written.set(el, { base, set });
	if (set !== now) el.setAttribute(attr, set);
}

/** Capture-phase, so it runs before `use:enhance` reads the address. */
export function keepViewOnSubmit(doc: Document = document) {
	doc.addEventListener(
		'submit',
		(e) => {
			const form = e.target as HTMLFormElement;
			if (form.getAttribute('method')?.toLowerCase() !== 'post') return;
			rewrite(form, 'action');
			const by = (e as SubmitEvent).submitter;
			if (by) rewrite(by, 'formaction');
		},
		true
	);
}
