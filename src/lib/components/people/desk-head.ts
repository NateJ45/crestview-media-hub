// What a part of Roles and teams, or of Safeguarding, hands the page to draw in its header: the page
// draws ONE header and one row of tabs (`{@render head(...)}`), and a part says only what is its own.
import type { Snippet } from 'svelte';
import type { Action, MenuItem } from '../ui/action.js';

export interface DeskHeader {
	/** One short sentence under the title (rarely needed). */
	lede?: string;
	/** One short line of state under the title. */
	status?: string;
	/** The part's one job, docked by the thumb on a phone. */
	primary?: Action;
	/** Everything else, behind "More". */
	menu?: MenuItem[];
}

/** The page's header snippet: a part renders it once, first. */
export type DeskHead = Snippet<[DeskHeader]>;
