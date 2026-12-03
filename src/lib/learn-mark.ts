// The one call an Academy page makes from `onMount` to say where the person is, so home can
// offer "Pick up where you left off" (src/lib/home/resume.ts). Fire and forget: it never throws,
// never blocks the page and never touches localStorage; the server decides whether it counts.
import { formatResume, type ResumeRef } from './home/resume.js';

export function markResume(ref: ResumeRef): void {
	try {
		void fetch('/my/learn/mark', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ ref: formatResume(ref) }),
			keepalive: true
		}).catch(() => {});
	} catch {
		/* nothing to do: home just has no resume card */
	}
}

/**
 * An action for a drill or trainer page: the place is marked only once the person has started
 * something there (a first press or key inside the page), never on a look. `when: false` waits
 * (a trainer's Explore tab is only looking).
 */
export function startsOn(node: HTMLElement, params: { ref: ResumeRef; when?: boolean }) {
	let current = params;
	let sent = false;
	const go = () => {
		if (sent || current.when === false) return;
		sent = true;
		markResume(current.ref);
	};
	node.addEventListener('pointerdown', go, true);
	node.addEventListener('keydown', go, true);
	return {
		update(next: { ref: ResumeRef; when?: boolean }) {
			current = next;
		},
		destroy() {
			node.removeEventListener('pointerdown', go, true);
			node.removeEventListener('keydown', go, true);
		}
	};
}

/** "Not now" on the home card: hides the current resume item (home_marks, no expiry). */
export async function hideResumeItem(): Promise<boolean> {
	try {
		const r = await fetch('/my/learn/mark', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ hide: true })
		});
		return r.ok;
	} catch {
		return false;
	}
}
