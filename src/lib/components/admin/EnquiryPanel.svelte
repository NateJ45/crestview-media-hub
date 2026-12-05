<script lang="ts">
	// The enquiry's record beside the board: the only place its contact details appear.
	import { Button, DetailPanel } from '../ui/index.js';
	import EnquiryTodo from './EnquiryTodo.svelte';
	import { contactHref } from '#lib/contact-link.js';
	import type { EnquiryTodo as Todo } from '#lib/server/newcomer.js';

	let {
		open = $bindable(false),
		id = '',
		name,
		contact,
		job,
		asked,
		stage,
		movedBy,
		emailed,
		question = null,
		todo = null,
		next = null,
		closed = false,
		busy = false,
		problem = '',
		onmove
	}: {
		/** The stage after this one, when there is one: the panel's main button. */
		next?: { id: string; label: string } | null;
		/** Already in "Not going ahead": the panel offers the way back instead. */
		closed?: boolean;
		busy?: boolean;
		/** A refused move, in the action's own words. */
		problem?: string;
		onmove?: (to: string) => void;
		todo?: Todo | null;
		/** The enquiry's number, for the Roster link only. */
		id?: string;
		open?: boolean;
		name: string;
		contact: string;
		job: string;
		/** When they asked, already in words ("Nov 21, 2:05 PM"). */
		asked: string;
		stage: string;
		/** "Alex, Nov 22, 9:10 AM" or empty. */
		movedBy: string;
		emailed: 'sent' | 'failed' | null;
		/** "Anything you'd like to ask?", as typed; null when they left it empty. */
		question?: string | null;
	} = $props();

	// The bare address or the digits only, never anything typed after them.
	const href = $derived(contactHref(contact));
</script>

{#snippet foot()}
	{#if closed}
		<Button variant="secondary" disabled={busy} onclick={() => onmove?.('new')}>
			Move back to New
		</Button>
	{:else}
		<Button variant="quiet" disabled={busy} onclick={() => onmove?.('closed')}>
			Not going ahead
		</Button>
		{#if next}
			<Button {busy} onclick={() => onmove?.(next.id)}>Move to {next.label}</Button>
		{/if}
	{/if}
{/snippet}

<DetailPanel bind:open title={name} footer={onmove ? foot : undefined}>
	<dl class="facts">
		<dt>Contact</dt>
		<dd>
			{#if href}<a {href}>{contact}</a>{:else}{contact}{/if}
		</dd>
		<dt>Interested in</dt>
		<dd>{job}</dd>
		{#if question}
			<dt>Their question</dt>
			<dd class="q">{question}</dd>
		{/if}
		<dt>Asked</dt>
		<dd>{asked}</dd>
		<dt>Stage</dt>
		<dd>{stage}</dd>
		{#if movedBy}
			<dt>Last moved by</dt>
			<dd>{movedBy}</dd>
		{/if}
		<dt>Email to leaders</dt>
		<dd>{emailed === 'sent' ? 'Sent' : emailed === 'failed' ? 'Not sent' : 'Not tried'}</dd>
	</dl>
	{#if problem}<p class="adm-problem" role="alert">{problem}</p>{/if}
	{#if todo}<EnquiryTodo {todo} links enquiryId={id} />{/if}
</DetailPanel>

<style>
	.facts {
		display: grid;
		grid-template-columns: max-content 1fr;
		gap: var(--s-2) var(--s-4);
		margin: 0;
	}
	.facts dt {
		color: var(--ink2);
		font-weight: var(--w-semi);
	}
	.facts .q {
		white-space: pre-line;
	}
	.facts dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
</style>
