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
