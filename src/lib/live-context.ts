// The (admin) layout's live connection, shared through context with the page headers and
// the shell (the sidebar's sync line, the phone header). Outside /admin there is none.
import { getContext } from 'svelte';
import type { LiveRota } from '#lib/live.svelte.js';

export const ADMIN_LIVE = Symbol('admin-live');

export function adminLive(): LiveRota | undefined {
	return getContext<LiveRota | undefined>(ADMIN_LIVE);
}
