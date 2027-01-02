<script lang="ts">
	// "Something's wrong?" during a live run: the panic cards in a sheet over the live view, your
	// job's cards (and the general ones) first, and a button that tells the caller you have a
	// problem. A fault logged from a card is listed with the run, against the item that was on.
	// The cards' own part is asked for together with their words, when the sheet opens: this page has
	// the hub's tightest script limit and most Sundays nobody opens it. docs/DESIGN.md "Live Sunday".
	import { page } from '$app/state';
	import Button from '../ui/Button.svelte';
	import Chip from '../ui/Chip.svelte';
	import LoadProblem from '../ui/LoadProblem.svelte';
	import Sheet from '../ui/Sheet.svelte';
	import Skeleton from '../ui/Skeleton.svelte';
	import { readPart } from '#lib/time-limit.js';
	import { can } from '#lib/capabilities.js';
	import { sundayShelved } from '#lib/sunday-shelf.js';
	import type { PanicDeck } from '#lib/panic.js';
	import type { LiveRunClient } from '#lib/live-run-client.svelte.js';

	let { lr }: { lr: LiveRunClient } = $props();

	let open = $state(false);
	let deck = $state<PanicDeck | null>(null);
	let Cards = $state.raw<typeof import('../panic/PanicCards.svelte').default | null>(null);
	let failed = $state(false);
	let every = $state(false);

	const roles = $derived(page.data.myRoles);
	const cards = $derived(!!roles && can(roles, 'gear.read'));
	// Shelved (sunday-shelf.ts): the cards stay, the tell is not offered.
	const canTell = $derived(
		!sundayShelved('problem-report') &&
			!!roles &&
			can(roles, 'team.enter') &&
			!lr.state.run?.youAreCaller
	);
	const mine = $derived(lr.state.flags.find((f) => f.mine));
	const shown = $derived.by<PanicDeck | null>(() => {
		if (!deck) return null;
		const jobs = deck.jobs;
		if (every || !jobs.length) return deck;
		return { jobs, cards: deck.cards.filter((c) => !c.job || jobs.includes(c.job)) };
	});

	async function show() {
		open = true;
		if (!cards || deck) return;
		failed = false;
		try {
			const [words, part] = await Promise.all([
				readPart<PanicDeck>('/live/help'),
				import('../panic/PanicCards.svelte')
			]);
			Cards = part.default;
			deck = words;
		} catch {
			failed = true;
		}
	}
</script>

{#if cards || canTell}
	<Button variant="secondary" size="lg" full icon="alert" onclick={show}>Something's wrong?</Button>
{/if}

<!-- The tell (and its "It's sorted") sits in the sheet's pinned footer, so it stays under the
     thumb while the cards scroll. -->
{#snippet tell()}
	{#if mine}
		<p class="told" role="status">{lr.state.run?.caller} can see that you have a problem.</p>
		<Button
			size="lg"
			variant="secondary"
			icon="check"
			busy={lr.busy}
			onclick={() => lr.say('unflag', { flagId: mine.id })}
		>
			It's sorted
		</Button>
	{:else}
		<Button size="lg" icon="hand" busy={lr.busy} onclick={() => lr.say('flag')}>
			Tell {lr.state.run?.caller} I have a problem
		</Button>
	{/if}
{/snippet}

<Sheet bind:open title="Something's wrong?" footer={canTell ? tell : undefined}>
	{#if canTell && lr.message}<p role="alert">{lr.message}</p>{/if}
	{#if cards}
		{#if shown && Cards}
			{#if deck && deck.jobs.length}
				<div>
					<Chip label="Show every card" selected={every} onclick={() => (every = !every)} />
				</div>
			{/if}
			<Cards deck={shown} mapInNewTab names />
		{:else if failed}
			<LoadProblem words="The help cards did not load. Check the connection." retry={show} />
		{:else}
			<Skeleton variant="rows" lines={5} delay={0} label="Loading the help cards" />
		{/if}
	{/if}
</Sheet>

<style>
	p {
		margin: 0;
	}
	/* In the footer the words take their own line above the button. */
	.told {
		flex: 1 0 100%;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
