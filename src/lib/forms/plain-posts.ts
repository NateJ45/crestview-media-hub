// A plain form (`use:enhance` with nothing of its own) whose post got no answer, because the wait
// ran out or the signal went, would be drawn by SvelteKit as the error page: the form and
// everything typed in it gone. Here that becomes an ordinary refusal carrying plain words, so the
// page stays as it is and the button comes back (docs/DESIGN.md "Waiting"). `busyEnhance` forms and
// posts sent from code have words of their own and are left alone. Wired in hooks.client.ts;
// tested in plain-posts.spec.ts.
import { lostWords } from './enhance.js';
import { OWN_BUSY } from './pending.svelte.js';

/** Where the post of a form goes, or null when the form is not a plain one. */
export function plainPost(form: HTMLFormElement, by: HTMLElement | null): string | null {
	if ((by?.getAttribute('formmethod') ?? form.getAttribute('method'))?.toLowerCase() !== 'post')
		return null;
	if (form.hasAttribute(OWN_BUSY)) return null;
	const to = by?.getAttribute('formaction') ?? form.getAttribute('action') ?? '';
	return new URL(to, form.ownerDocument.baseURI).href;
}

/** What a hub action answers when it refuses, carrying only `message`. */
export function refusal(message: string): Response {
	const data = JSON.stringify([{ message: 1 }, message]);
	return new Response(JSON.stringify({ type: 'failure', status: 503, data }), {
		status: 503,
		headers: { 'content-type': 'application/json' }
	});
}

/** `fetch` that answers a plain form's lost post with a refusal, and tells `say` the words. */
export function plainPosts(inner: typeof fetch, say: (words: string) => void) {
	const out = new Set<string>();
	return {
		/** A plain form is about to post to this address. */
		expect: (url: string) => void out.add(url),
		fetch: (async (input, init) => {
			const url = input instanceof Request ? input.url : String(input);
			const action = new Headers(init?.headers).has('x-sveltekit-action');
			const plain = action && out.delete(url);
			try {
				return await inner(input, init);
			} catch (e) {
				if (!plain || (e as Error)?.name === 'AbortError') throw e;
				const words = lostWords(e);
				say(words);
				return refusal(words);
			}
		}) as typeof fetch
	};
}
