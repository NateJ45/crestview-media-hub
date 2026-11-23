<script lang="ts">
	// One enquiry on the board: the name (opens the panel), what they are interested in, how
	// long ago, and whether the coordinators were emailed. No contact details here.
	import { Badge } from '../ui/index.js';

	let {
		name,
		job,
		ago,
		emailed,
		onopen
	}: {
		name: string;
		job: string;
		ago: string;
		emailed: 'sent' | 'failed' | null;
		onopen: () => void;
	} = $props();
</script>

<div class="ec">
	<button type="button" class="name" onclick={onopen}>{name}</button>
	<p class="meta">{job}{ago ? `. ${ago}` : ''}</p>
	{#if emailed === 'sent'}
		<Badge tone="ok" dot>Coordinators emailed</Badge>
	{:else if emailed === 'failed'}
		<Badge tone="warn" dot>Email not sent</Badge>
	{/if}
</div>

<style>
	.ec {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-1);
	}
	.name {
		min-height: 44px;
		margin: -8px 0 -8px -4px;
		padding: 0 var(--s-1);
		border: 0;
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-size: var(--t-md);
		font-weight: 700;
		text-align: left;
		cursor: pointer;
	}
	.name:hover {
		color: var(--acc);
		text-decoration: underline;
	}
	.name:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 1px;
		border-radius: var(--r-sm);
	}
	.meta {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
