// When the app may take a new build by itself (Nathan, 2026-12-06: his phone drew a new home
// with the old code in the middle of a service, because an update waited for a Reload tap).
// Pure, so the rules are a test. `UpdateNotice.svelte` is the only caller.
//
//   now    reload this page at once: the person has only just opened the app or brought it back
//          to the front and has not touched it yet, so nothing of theirs is on screen to lose.
//   next   keep the page; the next press on a link loads its page in full on the new build.
//   wait   leave it to the Reload notice (offline: a reload would land on the offline page).

export interface UpdateMoment {
	/** `navigator.onLine`. Offline in the booth, a reload would lose the page they are reading. */
	online: boolean;
	/** No press or key since the page loaded or last came back to the front. */
	untouched: boolean;
	/** Something of theirs is on screen: typed words, an open dialog, a page that holds moments. */
	busy: boolean;
}

export type UpdateStep = 'now' | 'next' | 'wait';

export function updateStep(m: UpdateMoment): UpdateStep {
	if (!m.online) return 'wait';
	return m.untouched && !m.busy ? 'now' : 'next';
}

/** The fields a reload would empty: text the person typed that the page has not saved. */
const TYPED =
	'textarea, input:not([type]), input[type="text"], input[type="search"], input[type="email"], input[type="tel"], input[type="url"], input[type="number"], input[type="date"], input[type="time"], [contenteditable="true"]';

/**
 * Is something of the person's on screen that a reload would throw away? Typed words that differ
 * from what the page first held, an open dialog or sheet, or a page that asked moments to wait
 * (an exam before it is marked, a lesson check).
 */
export function pageBusy(doc: Document): boolean {
	if (doc.querySelector('dialog[open], [aria-modal="true"], [data-hold-moments]')) return true;
	for (const el of doc.querySelectorAll<HTMLElement>(TYPED)) {
		if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
			if (el.value !== el.defaultValue) return true;
		} else if ((el.textContent ?? '').trim()) return true;
	}
	return false;
}

/** The longest a page waits for a new worker to say it has taken over before it loads anyway. */
export const TAKE_OVER_MS = 2500;

/**
 * Ask a waiting worker to take over, then go once: when told it has (call what this returns), or
 * after `TAKE_OVER_MS` at most. A worker can stay silent for minutes (the old one is held by a page
 * still streaming, or the phone has put it to sleep), and Reload must never just spin (2026-12-20).
 */
export function takeOver(
	worker: Pick<ServiceWorker, 'state' | 'postMessage'> | null,
	go: () => void
): () => void {
	let gone = false;
	const leave = () => {
		if (gone) return;
		gone = true;
		clearTimeout(limit);
		go();
	};
	const limit = setTimeout(leave, TAKE_OVER_MS);
	// Another tab may have switched the new worker in already: then only the page is old.
	if (!worker || worker.state === 'activated' || worker.state === 'redundant') leave();
	else {
		try {
			worker.postMessage({ type: 'skip-waiting' });
		} catch {
			leave();
		}
	}
	return leave;
}
