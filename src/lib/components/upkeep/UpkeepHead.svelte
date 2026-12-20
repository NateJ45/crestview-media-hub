<script lang="ts">
	// The top of every part: the page's title (Hub upkeep, or that part's own old title for someone
	// who has one part), the part's one status line and action, then the one "Show" menu.
	import type { Action } from '#lib/components/ui/action.js';
	import { UPKEEP_OLD_TITLES, UPKEEP_TITLE, type UpkeepView } from '#lib/upkeep-views.js';
	import AdminHeader from '../../../routes/(admin)/admin/AdminHeader.svelte';
	import ShowMenu from './ShowMenu.svelte';

	let {
		view,
		views,
		status,
		primary,
		menu = true
	}: {
		view: UpkeepView;
		views: readonly UpkeepView[];
		status?: string;
		primary?: Action;
		/** False where the part draws the menu in a row of its own (Feedback). */
		menu?: boolean;
	} = $props();
</script>

<AdminHeader title={views.length > 1 ? UPKEEP_TITLE : UPKEEP_OLD_TITLES[view]} {status} {primary} />
{#if menu && views.length > 1}
	<div class="cluster"><ShowMenu {view} {views} /></div>
{/if}
