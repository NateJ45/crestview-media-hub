// The (admin) layout's live connection, shared with each page's header through context.
import { getContext } from 'svelte';
import type { LiveRota } from '#lib/live.svelte.js';

export const ADMIN_LIVE = Symbol('admin-live');

export function adminLive(): LiveRota | undefined {
	return getContext<LiveRota | undefined>(ADMIN_LIVE);
}
