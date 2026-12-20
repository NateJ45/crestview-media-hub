<script lang="ts">
	// Hub upkeep's one "Show" menu: Feedback, Search, Speed, Chat oversight, Logs. Drawn only when the
	// person may open more than one part (someone with one part gets no menu).
	import { goto } from '$app/navigation';
	import { ViewMenu } from '#lib/components/ui/index.js';
	import { UPKEEP_VIEW_LABELS, upkeepHref, type UpkeepView } from '#lib/upkeep-views.js';

	let { view, views }: { view: UpkeepView; views: readonly UpkeepView[] } = $props();
</script>

{#if views.length > 1}
	<ViewMenu
		options={views.map((v) => ({ value: v, label: UPKEEP_VIEW_LABELS[v] }))}
		value={view}
		onpick={(v) => goto(upkeepHref(v as UpkeepView))}
	/>
{/if}
