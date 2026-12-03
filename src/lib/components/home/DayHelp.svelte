<script lang="ts">
	// "Something's wrong" on the home during a service when nobody is calling it from the hub:
	// the panic cards in a Sheet, one press away, your job's cards first (the same deck LiveHelp
	// opens, from /live/help). With a run being called, LiveHelp is used instead: it also lets
	// you tell the caller you have a problem. docs/DESIGN.md "Sunday mode".
	import Button from '../ui/Button.svelte';
	import Chip from '../ui/Chip.svelte';
	import Sheet from '../ui/Sheet.svelte';
	import PanicCards from '../panic/PanicCards.svelte';
	import type { PanicDeck } from '#lib/panic.js';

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

<Button variant="secondary" size="lg" full icon="alert" onclick={show}>Something's wrong</Button>

<Sheet bind:open title="Something's wrong">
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
