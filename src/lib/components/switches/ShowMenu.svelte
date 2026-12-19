<script lang="ts">
	// The Switches page's one "Show" menu: the switches, Links and checks, Booth links. Drawn only
	// when the person may open more than one part (an editor, who has Links and checks alone, gets
	// no menu).
	import { goto } from '$app/navigation';
	import { ViewMenu } from '#lib/components/ui/index.js';
	import { SWITCH_VIEW_LABELS, switchesViewHref, type SwitchesView } from '#lib/switches-views.js';

	let { view, views }: { view: SwitchesView; views: readonly SwitchesView[] } = $props();
</script>

{#if views.length > 1}
	<ViewMenu
		options={views.map((v) => ({ value: v, label: SWITCH_VIEW_LABELS[v] }))}
		value={view}
		onpick={(v) => goto(switchesViewHref(v as SwitchesView))}
	/>
{/if}
