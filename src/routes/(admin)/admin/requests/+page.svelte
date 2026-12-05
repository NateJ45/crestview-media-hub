<script lang="ts">
	// Media requests for leaders and church staff: the board for leaders, "My requests" for
	// everyone (RequestsBoard). The header's one line of state is the count waiting, its one
	// action is "Ask for something", and a leader's two views are view chips kept in the address
	// (`?view=mine`): the same chips every leader page uses for the views under its tab, so the
	// page never stacks a second underlined strip under the destination's tabs.
	import { page } from '$app/state';
	import { Button, Chip, ChipRow } from '#lib/components/ui/index.js';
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
	let asking = $state(false);
</script>

<AdminHeader {status}>
	{#snippet actions()}
		<Button icon="plus" onclick={() => (asking = true)}>Ask for something</Button>
	{/snippet}
</AdminHeader>
<!-- The view chips sit as close under the destination's tabs as its own sub-views do. -->
<div class="adm-col" style:gap="var(--s-3)">
	{#if data.board}
		<ChipRow kind="views" label="Which requests">
			<Chip href="/admin/requests" label="Board" selected={view === 'board'} />
			<Chip href="/admin/requests?view=mine" label="My requests" selected={view === 'mine'} />
		</ChipRow>
	{/if}
	<RequestsBoard {data} {form} {view} bind:askOpen={asking} />
</div>
