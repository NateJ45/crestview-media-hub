<script lang="ts">
	// "This guide", the card beside a guide (docs/DESIGN.md "Guide page"): one button leads, the words
	// for somebody who may change them, "Mark as read" for everybody else (`done`). Everything else is
	// one quiet list under it, never a stack of equal buttons. Folded, the same things are in the
	// header, the phone's Contents sheet and the foot of the guide, so the card goes.
	import type { Snippet } from 'svelte';
	import { Button, Card } from '#lib/components/ui/index.js';
	import type { EditHere } from '#lib/wiki/edit-here.svelte.js';
	import EditLink from './EditLink.svelte';
	import { backToSearch, searchState } from './search-state.svelte.js';

	let {
		edit,
		canEdit,
		assign = null,
		checklist = false,
		onshare,
		onprint,
		done,
		fix
	}: {
		edit: EditHere;
		canEdit: boolean;
		/** "Assign": where a leader gives this guide to somebody. */
		assign?: string | null;
		/** A job's own section has a checklist. */
		checklist?: boolean;
		onshare: () => void;
		onprint: () => void;
		/** "Mark as read", or the step of a learning path this guide is. */
		done?: Snippet;
		/** "Suggest a fix", for somebody who may not edit. */
		fix?: Snippet;
	} = $props();
</script>

<Card class="pa-beside-only" title="This guide" pad="md">
	<div class="pa-acts">
		{#if canEdit}<EditLink {edit} full lead />{/if}
		{@render done?.()}
	</div>
	<div class="more" class:led={canEdit || !!done}>
		{#if assign}<Button variant="quiet" icon="route" href={assign}>Assign</Button>{/if}
		<Button variant="quiet" icon="link" onclick={onshare}>Share</Button>
		<Button variant="quiet" icon="print" onclick={onprint}>Print</Button>
		{#if checklist}
			<Button variant="quiet" icon="list" href="/my/checklist">My checklist</Button>
		{/if}
		{#if searchState.lastQuery}
			<Button variant="quiet" icon="search" onclick={() => backToSearch()}>Back to search</Button>
		{/if}
		{@render fix?.()}
	</div>
</Card>

<style>
	.more {
		display: grid;
	}
	.led {
		margin-top: var(--s-3);
		padding-top: var(--s-2);
		border-top: 1px solid var(--ln);
	}
	/* Every row starts at the same edge as the button above it, and is a full touch high. */
	.more > :global(*) {
		justify-content: flex-start;
		min-height: var(--tap);
	}
</style>
