// Posts one of a worship file's actions (archive, bring back, move, read again, "Looks right") from
// a button or a menu, and says the answer in a toast. The actions answer `done` or `problem`
// (server/worship-file-actions.ts), so this reads those two. The page's data is reloaded after.
import { deserialize } from '$app/forms';
import { reloadPage } from '#lib/reload.js';
import { lostWords, NETWORK_WORDS } from '#lib/forms/enhance.js';
import { toast } from '#lib/toast.svelte.js';
import type { ListFile } from '#lib/worship-files.js';

/** Posts `action` (an address such as `?/fileArchive`). Returns whether it worked. */
export async function postFile(action: string, fields: Record<string, string> | FormData) {
	const body = new FormData();
	if (fields instanceof FormData) for (const [k, v] of fields) body.set(k, v);
	else for (const [k, v] of Object.entries(fields)) body.set(k, v);
	try {
		const res = await fetch(action, {
			method: 'POST',
			body,
			headers: { accept: 'application/json', 'x-sveltekit-action': 'true' }
		});
		const r = deserialize(await res.text());
		const words = (v: unknown) => (typeof v === 'string' && v ? v : '');
		if (r.type === 'success') {
			await reloadPage();
			toast.show({ message: words(r.data?.done) || 'Done.', tone: 'ok' });
			return true;
		}
		toast.show({
			message:
				r.type === 'failure' ? words(r.data?.problem) || 'That did not work.' : NETWORK_WORDS,
			tone: 'error'
		});
	} catch (e) {
		toast.show({ message: lostWords(e), tone: 'error' });
	}
	return false;
}

export interface FileMenuItem {
	label: string;
	onselect: () => void;
}

/**
 * A file's "More" list: the row's menu button and its right-click menu are this one list. The
 * service page and Switches both name the actions `file...` (the old page's names are kept only
 * for an old tab).
 */
export function fileMenu(f: ListFile): FileMenuItem[] {
	const send = (name: string) => () => void postFile(`?/${name}`, { id: f.id });
	return [
		f.status === 'active'
			? { label: 'Archive', onselect: send('fileArchive') }
			: { label: 'Bring back', onselect: send('fileUnarchive') },
		{ label: 'Read again', onselect: send('fileReread') },
		...(f.alert ? [{ label: 'Looks right', onselect: send('fileChecked') }] : [])
	];
}
