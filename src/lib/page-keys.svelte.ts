// The single keys of the page that is open. A component says which keys it has while it is on screen
// and `ShortcutHelp` (one per shell) listens for them and lists them, so a key is never listed where
// it does nothing and never works unlisted. Give only keys the person may use, and only for things
// that also have a button. docs/DESIGN.md "Keyboard shortcuts".
import { untrack } from 'svelte';
import type { PageKey } from './shortcuts.js';

let sets = $state.raw<readonly (() => readonly PageKey[])[]>([]);

class PageKeys {
	/** The list of keys is open. */
	listOpen = $state(false);
	/** The keys of everything on screen; the first to claim a letter keeps it. */
	get all(): PageKey[] {
		const seen: Record<string, true> = {};
		return sets.flatMap((s) => s()).filter((k) => !seen[k.key] && (seen[k.key] = true));
	}
}
export const pageKeys = new PageKeys();

/** Call while a component is being set up. `keys` is read again whenever what it reads changes. */
export function usePageKeys(keys: () => readonly PageKey[]): void {
	$effect(() => {
		untrack(() => (sets = [...sets, keys]));
		return () => {
			sets = sets.filter((s) => s !== keys);
		};
	});
}
