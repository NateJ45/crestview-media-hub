<script lang="ts">
	// Media requests for leaders and church staff: the board for leaders, "My requests" for
	// everyone (RequestsBoard). The header's one line of state is the count waiting, its one
	// action is "Ask for something", and a leader's two views are Tabs kept in the address
	// (`?view=mine`), like every other page's views.
	import { page } from '$app/state';
	import { Button, Tabs } from '#lib/components/ui/index.js';
	import RequestsBoard from '#lib/components/requests/RequestsBoard.svelte';
	import AdminHeader from '../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const waiting = $derived((data.board?.cards ?? []).filter((c) => c.stage === 'new').length);
	const status = $derived(
		data.board
			? waiting
				? `${waiting} new, waiting for a leader. Nothing here emails anyone.`
				: 'Nothing is waiting for a leader. Nothing here emails anyone.'
			: 'Your requests to the Media Team. Nothing here emails anyone.'
	);
	const view = $derived(
		data.board && page.url.searchParams.get('view') !== 'mine' ? 'board' : 'mine'
	);
	const views = [
		{ href: '/admin/requests', label: 'Board', sem: 'requests' },
		{ href: '/admin/requests?view=mine', label: 'My requests', sem: 'details' }
	];
	let asking = $state(false);
</script>

<AdminHeader {status}>
	{#snippet actions()}
		<Button icon="plus" onclick={() => (asking = true)}>Ask for something</Button>
	{/snippet}
</AdminHeader>
{#if data.board}
	<div class="views">
		<Tabs
			items={views}
			current={view === 'mine' ? views[1].href : views[0].href}
			label="Which requests"
			stay
		/>
	</div>
{/if}
<RequestsBoard {data} {form} {view} bind:askOpen={asking} />

<style>
	.views {
		margin-bottom: var(--s-5);
	}
</style>
