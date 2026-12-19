<script lang="ts">
	// Requests: ask the Media Team for work and follow each request. Leaders (requests.manage) also
	// get the board; their two views are one "Show" menu kept in the address (`?view=board`), and
	// the list a team member sees is the default. The list and the form are the shared MyRequests;
	// the header's one action is "Ask for something".
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { Button, PageHeader, ViewMenu } from '#lib/components/ui/index.js';
	import RequestsBoard from '#lib/components/requests/RequestsBoard.svelte';
	import MyRequests from '#lib/components/requests/MyRequests.svelte';
	import { viewParam } from '#lib/view-param.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const view = $derived(
		data.board ? viewParam(page.url, 'view', ['board', 'mine'] as const, 'mine') : 'mine'
	);
	const waiting = $derived((data.board?.cards ?? []).filter((c) => c.stage === 'new').length);
	const status = $derived(
		data.board && view === 'board'
			? waiting
				? `${waiting} new, waiting for a leader.`
				: 'Nothing is waiting for a leader.'
			: undefined
	);
	let asking = $state(false);
</script>

<svelte:head><title>Requests · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader title="Requests" {status}>
		{#snippet actions()}
			<Button icon="plus" onclick={() => (asking = true)}>Ask for something</Button>
		{/snippet}
	</PageHeader>
	{#if data.board}
		<div>
			<ViewMenu
				options={[
					{ value: 'mine', label: 'My requests' },
					{ value: 'board', label: 'Board' }
				]}
				value={view}
				onpick={(v) =>
					goto(v === 'board' ? '?view=board' : '?', { replaceState: true, reset: false })}
			/>
		</div>
		<RequestsBoard {data} {form} {view} bind:askOpen={asking} />
	{:else}
		<MyRequests mine={data.mine} given={data.given} {form} bind:open={asking} rail />
	{/if}
</div>
