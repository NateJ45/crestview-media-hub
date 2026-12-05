// Start (or reopen) a direct message from the browser: the "Message" button on a profile card and
// the New message picker both post opaque ids to /my/chat/dm `open` (server/chat.ts `openDm`
// checks every person again: adults only, chat open to them). Opens the conversation on success;
// otherwise returns the calm words to show.
import { goto, invalidate } from '$app/navigation';
import { deserialize } from '$app/forms';

export async function startDm(pids: readonly string[]): Promise<string | null> {
	const fd = new FormData();
	for (const p of pids) fd.append('person', p);
	try {
		const res = await fetch('/my/chat/dm?/open', {
			method: 'POST',
			body: fd,
			headers: { 'x-sveltekit-action': 'true' }
		});
		const r = deserialize(await res.text());
		if (r.type === 'redirect') {
			await invalidate('chat:rooms');
			await goto(r.location);
			return null;
		}
		if (r.type === 'failure') return String(r.data?.message ?? 'That is not available now.');
		return 'That is not available now.';
	} catch {
		return 'No connection. Try again in a moment.';
	}
}
