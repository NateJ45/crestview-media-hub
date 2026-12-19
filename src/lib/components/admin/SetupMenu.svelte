<script lang="ts">
	// Rota setup's one "Show" menu: Services and places, Jobs. Drawn only when the person may open
	// both (a leader of a team added in the hub has Jobs alone, so no menu).
	import { goto } from '$app/navigation';
	import { ViewMenu } from '#lib/components/ui/index.js';
	import { SETUP_VIEW_LABELS, setupViewHref, type SetupView } from '#lib/setup-views.js';

	let { view, views }: { view: SetupView; views: readonly SetupView[] } = $props();
</script>

{#if views.length > 1}
	<ViewMenu
		options={views.map((v) => ({ value: v, label: SETUP_VIEW_LABELS[v] }))}
		value={view}
		onpick={(v) => goto(setupViewHref(v as SetupView))}
	/>
{/if}
