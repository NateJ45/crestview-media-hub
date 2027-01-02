<script lang="ts">
	// "Mark as read": what a reader came to a guide to finish, and what is next (docs/DESIGN.md "Edit
	// on the guide", "The guide's own card"). Opened from a step of a learning path ("?step="), one
	// press ticks that step too and the next button goes on along the path; otherwise it keeps the
	// guide as read and offers the next guide. Reading to the end marks a guide by itself, so then it
	// only says so. Beside the guide it leads the card; under it, on a phone, it shows for a step.
	import Icon from '#lib/components/Icon.svelte';
	import { Button } from '#lib/components/ui/index.js';
	import { jobName } from '#lib/catalog.js';
	import type { GuideStep } from '#lib/training-paths.js';

	let {
		read,
		step = null,
		next = null,
		lead = true,
		panel = false,
		busy = false,
		onread
	}: {
		/** This guide is kept as read. */
		read: boolean;
		/** The path step this guide was opened from. */
		step?: GuideStep | null;
		next?: { slug: string; title: string } | null;
		/** The main thing to do here: a solid button. Somebody who may edit has Edit for that. */
		lead?: boolean;
		/** On its own pale panel: under the words on a phone. */
		panel?: boolean;
		busy?: boolean;
		onread: () => void;
	} = $props();

	const done = $derived(step ? step.done : read);
	const path = $derived(step ? `/my/learn/paths?job=${step.job}` : '');
	const where = $derived(step ? `Step ${step.n} of ${step.total}, ${jobName(step.job)}` : '');

	// The button somebody pressed turns into the next one, so the keyboard stays where it was.
	let box = $state<HTMLElement>();
	let pressed = false;
	function press() {
		pressed = true;
		onread();
	}
	$effect(() => {
		if (!done || !pressed) return;
		pressed = false;
		const at = document.activeElement;
		if (at && at !== document.body) return;
		(box?.querySelector('a') ?? box?.querySelector<HTMLElement>('.ok'))?.focus({
			preventScroll: true
		});
	});
</script>

<div class="gd" class:panel bind:this={box}>
	{#if done}
		<p class="ok" role="status" tabindex="-1">
			<span class="tick" aria-hidden="true"><Icon name="check" size={16} stroke={3} /></span>
			<span>
				<strong>You have read this.</strong>
				{#if where}<span class="sub">{where}: done.</span>{/if}
			</span>
		</p>
		{#if step}
			<Button full href={path} iconEnd="arrow-right" variant={lead ? 'primary' : 'secondary'}>
				{step.next ? `Next: ${step.next}` : 'Back to your path'}
			</Button>
		{:else if next}
			<Button full variant="secondary" href="/wiki/{next.slug}" iconEnd="arrow-right">
				Next: {next.title}
			</Button>
		{/if}
	{:else}
		{#if where}<p class="sub">{where}</p>{/if}
		<Button
			type="button"
			full
			icon="check"
			variant={lead ? 'primary' : 'secondary'}
			{busy}
			onclick={press}
		>
			{step ? 'I have read this' : 'Mark as read'}
		</Button>
	{/if}
</div>

<style>
	.gd {
		display: grid;
		gap: var(--s-3);
		min-width: 0;
	}
	.panel {
		padding: var(--s-4);
		border-radius: var(--r-lg);
		background: var(--skybg);
	}
	.ok {
		display: flex;
		align-items: flex-start;
		gap: var(--s-2);
		margin: 0;
	}
	.ok strong {
		display: block;
		font-weight: var(--w-semi);
	}
	.tick {
		flex: none;
		display: inline-grid;
		place-items: center;
		width: var(--s-6);
		height: var(--s-6);
		border-radius: var(--r-pill);
		background: var(--okbg);
		color: var(--ok);
	}
	.sub {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	/* A long next step stays two lines at most, in a button that grows. */
	.gd :global(.btn) {
		min-width: 0;
		text-wrap: balance;
	}
</style>
