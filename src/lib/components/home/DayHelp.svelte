<script lang="ts">
	// "Something's wrong?" on the home during a service when nobody is calling it from the hub:
	// the panic cards in a Sheet, one press away, your job's cards first (the same deck LiveHelp
	// opens, from /live/help). With a run being called, LiveHelp is used instead: it also lets
	// you tell the caller you have a problem. docs/DESIGN.md "Sunday mode".
	import Button from '../ui/Button.svelte';
	import Icon from '../Icon.svelte';
	import Chip from '../ui/Chip.svelte';
	import Sheet from '../ui/Sheet.svelte';
	import PanicCards from '../panic/PanicCards.svelte';
	import type { PanicDeck } from '#lib/panic.js';

	let { preview = false }: { preview?: boolean } = $props();
	let open = $state(false);
	let deck = $state<PanicDeck | null>(null);
	let failed = $state(false);
	let every = $state(false);

	const shown = $derived.by<PanicDeck | null>(() => {
		if (!deck) return null;
		const jobs = deck.jobs;
		if (every || !jobs.length) return deck;
		return { jobs, cards: deck.cards.filter((c) => !c.job || jobs.includes(c.job)) };
	});

	async function show() {
		open = true;
		if (deck) return;
		failed = false;
		try {
			const res = await fetch('/live/help', { headers: { accept: 'application/json' } });
			if (!res.ok) throw new Error(String(res.status));
			deck = (await res.json()) as PanicDeck;
		} catch {
			failed = true;
		}
	}
</script>

{#if preview}
	<!-- A previewed home draws no write control: the same look, but a plain link. -->
	<a class="help" href="/my/help"><Icon name="alert" size={20} stroke={2.3} />Something's wrong?</a>
{:else}
	<button type="button" class="help" onclick={show}>
		<Icon name="alert" size={20} stroke={2.3} />Something's wrong?
	</button>
{/if}

<Sheet bind:open title="Something's wrong?">
	{#if shown}
		{#if deck && deck.jobs.length}
			<div>
				<Chip label="Show every card" selected={every} onclick={() => (every = !every)} />
			</div>
		{/if}
		<PanicCards deck={shown} />
		<Button variant="quiet" href="/my/help">More help and the problem form</Button>
	{:else if failed}
		<p role="alert">The help cards did not load. Check the connection and open this again.</p>
		<Button variant="quiet" href="/my/help">Open the help page</Button>
	{:else}
		<p role="status">Loading the help cards.</p>
	{/if}
</Sheet>

<style>
	/* Full contrast, never a ghost: this is the button someone reaches for when a service goes
	   wrong. 44px at least, the shared focus ring, and the same look as a link in a preview. */
	.help {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--s-2);
		width: 100%;
		min-height: max(44px, var(--control-lg, 48px));
		padding: 0 var(--s-4);
		border: 2px solid var(--ink);
		border-radius: var(--r-sm);
		background: var(--panel);
		color: var(--ink);
		font: inherit;
		font-weight: var(--w-bold);
		text-decoration: none;
		cursor: pointer;
	}
	.help:hover {
		background: var(--ink);
		color: var(--panel);
	}
</style>
