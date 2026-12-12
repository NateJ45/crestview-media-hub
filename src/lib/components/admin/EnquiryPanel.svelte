<script lang="ts">
	// The enquiry's record beside the board: the only place its contact details appear.
	import { Button, DetailPanel } from '../ui/index.js';
	import EnquiryTodo from './EnquiryTodo.svelte';
	import BringIn from './BringIn.svelte';
	import { contactHref } from '#lib/contact-link.js';
	import type { EnquiryTodo as Todo, ShadowPlan } from '#lib/server/newcomer.js';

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
		plan = null,
		suggested = null,
		firstSunday = null,
		bring = null,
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
		/** Their first Sunday, once they are on the Roster and one is planned. */
		plan?: ShadowPlan | null;
		/** The training job they ticked first ("camera"), to start the Watching picker on. */
		suggested?: string | null;
		/** The days and buddies to pick from; null when this leader may not plan a first Sunday. */
		firstSunday?: { days: string[]; onRota: string[] } | null;
		/** The worship board's "Bring them in" (Joined cards only); null elsewhere. */
		bring?: {
			place: 'band' | 'choir' | 'both';
			done: { place: 'band' | 'choir' | 'both'; placed: boolean } | null;
			needsEmail: boolean;
		} | null;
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
	{#if bring}<BringIn {id} {name} {...bring} />{/if}
	{#if todo}
		<EnquiryTodo {todo} links enquiryId={id} {name} {plan} {suggested} {firstSunday} />
	{/if}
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
