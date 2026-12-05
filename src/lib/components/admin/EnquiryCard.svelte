<script lang="ts">
	// One enquiry on the board: the name (opens the panel), what they are interested in, how
	// long ago, and whether the coordinators were emailed. No contact details here.
	import { Badge } from '../ui/index.js';
	import EnquiryTodo, { todoLine } from './EnquiryTodo.svelte';
	import type { EnquiryTodo as Todo } from '#lib/server/newcomer.js';

	let {
		name,
		job,
		ago,
		emailed,
		todo = null,
		short = false,
		onopen
	}: {
		/** On a phone the to-do is one line ("Still to do: day, buddy"); the full list is in the panel. */
		short?: boolean;
		/** Shown once they have tried or joined: what is left to do by hand. */
		todo?: Todo | null;
		name: string;
		job: string;
		ago: string;
		emailed: 'sent' | 'failed' | null;
		onopen: () => void;
	} = $props();
</script>

<div class="ec" data-tour="enquiry-card">
	<button type="button" class="name" onclick={onopen}>{name}</button>
	<p class="meta">{job}{ago ? `. ${ago}` : ''}</p>
	{#if emailed === 'sent'}
		<Badge tone="ok" dot>Leaders emailed</Badge>
	{:else if emailed === 'failed'}
		<Badge tone="warn" dot>Email not sent</Badge>
	{/if}
	{#if todo && short}
		<p class="line">{todoLine(todo)}</p>
	{:else if todo}
		<EnquiryTodo {todo} />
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
		margin: calc(var(--s-2) * -1) 0 calc(var(--s-2) * -1) calc(var(--s-1) * -1);
		padding: 0 var(--s-1);
		border: 0;
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-size: var(--t-base);
		font-weight: var(--w-bold);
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
	.line {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.meta {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
