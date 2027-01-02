// "Edit" on the guide itself (docs/REFERENCE.md "Guides", "Edit on the guide"): the guide's own
// title, summary and Markdown, read from and published to /admin/wiki/<id>/words.json.
import type { LinkChoice } from '#lib/editor/registry.js';
import type { GuideWords } from './change-note.js';

export interface OpenWords extends GuideWords {
	/** The stamp the words were read at, so a change by someone else is never written over. */
	base: string;
	/** The guides "Link to a guide" can pick from. */
	links: LinkChoice[];
}
type Opened = { ok: true; words: OpenWords } | { ok: false; full: boolean; message: string };
type Sent = { ok: true; unchanged: boolean; base: string } | { ok: false; message: string };

const at = (id: string) => `/admin/wiki/${encodeURIComponent(id)}/words.json`;
const OFFLINE = 'That did not go through. Check the connection and try again.';

/** The words to edit. `full`: this guide has to open in the full editor instead. */
export async function openWords(id: string): Promise<Opened> {
	try {
		const res = await fetch(at(id), { headers: { accept: 'application/json' } });
		const got = (await res.json()) as Partial<OpenWords> & { ok?: boolean; full?: boolean };
		if (got.ok) return { ok: true, words: got as OpenWords };
		const message = (got as { message?: string }).message ?? OFFLINE;
		return { ok: false, full: !!got.full, message };
	} catch {
		return { ok: false, full: false, message: OFFLINE };
	}
}

/** Put the words live. The history row's note is worked out on the server. */
export async function publishWords(
	id: string,
	words: GuideWords & { base: string }
): Promise<Sent> {
	try {
		const res = await fetch(at(id), {
			method: 'POST',
			headers: { 'content-type': 'application/json', accept: 'application/json' },
			body: JSON.stringify({
				title: words.title,
				summary: words.summary,
				body: words.body,
				base: words.base
			})
		});
		const got = (await res.json()) as {
			ok?: boolean;
			unchanged?: boolean;
			base?: string;
			message?: string;
		};
		if (got.ok) return { ok: true, unchanged: !!got.unchanged, base: got.base ?? words.base };
		return { ok: false, message: got.message || OFFLINE };
	} catch {
		return { ok: false, message: `${OFFLINE} Your words are still here.` };
	}
}
