<script lang="ts">
	// Requests for a team member: ask the Media Team for work and follow each request.
	// The list and the form are the shared MyRequests (also used on /admin/requests); the one
	// action, "Ask for something", is in the header row like every other page.
	import { Button, PageHeader } from '#lib/components/ui/index.js';
	import MyRequests from '#lib/components/requests/MyRequests.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let asking = $state(false);
</script>

<svelte:head><title>Requests · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title="Requests"
		lede="Ask the Media Team for a graphic, a slide, a video, photos or AV for an event."
	>
		{#snippet actions()}
			<Button icon="plus" onclick={() => (asking = true)}>Ask for something</Button>
		{/snippet}
	</PageHeader>
	<MyRequests mine={data.mine} given={data.given} {form} bind:open={asking} rail />
</div>
