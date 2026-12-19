<script lang="ts">
	// Hub upkeep: feedback (default), search, speed, chat oversight and the logs, picked by the
	// Show menu (`?show=`). Each part is its own component under components/upkeep/; the load gives
	// a person only the parts they may open.
	import ChatView from '#lib/components/upkeep/ChatView.svelte';
	import FeedbackView from '#lib/components/upkeep/FeedbackView.svelte';
	import LogsView from '#lib/components/upkeep/LogsView.svelte';
	import SearchView from '#lib/components/upkeep/SearchView.svelte';
	import SpeedView from '#lib/components/upkeep/SpeedView.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

{#if data.view === 'search'}
	<SearchView {data} message={form?.message ?? null} />
{:else if data.view === 'speed'}
	<SpeedView {data} />
{:else if data.view === 'chat'}
	<ChatView {data} />
{:else if data.view === 'logs'}
	<LogsView {data} />
{:else}
	<FeedbackView {data} />
{/if}
