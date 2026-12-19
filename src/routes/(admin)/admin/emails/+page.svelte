<script lang="ts">
	// The hub's emails: the emails (default), the send history and the Creative previews, picked by
	// the Show menu (`?view=`, step 11 part 4). Each view is its own component under
	// components/content/emails/; the load gives a person only the views they may open.
	import CreativeView from '#lib/components/content/emails/CreativeView.svelte';
	import HistoryView from '#lib/components/content/emails/HistoryView.svelte';
	import PreviewsView from '#lib/components/content/emails/PreviewsView.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

{#if data.view === 'history'}
	<HistoryView {data} />
{:else if data.view === 'creative'}
	<CreativeView {data} />
{:else}
	<PreviewsView {data} {form} />
{/if}
