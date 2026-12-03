<script lang="ts">
	// "Something's wrong": a list of symptoms (the viewer's own job first) and one open card,
	// with "This fixed it" / "Still broken" at the end, which logs a fault with the card and
	// the step reached. Self-contained on purpose, so the live Sunday mode can put it in a
	// Sheet without changes: it takes a deck from loadPanicDeck, posts to its own endpoint and
	// lays out by the width of its box, not the window (docs/DESIGN.md "Panic cards").
	import { tick } from 'svelte';
	import { Button, EmptyState } from '#lib/components/ui/index.js';
	import { jobWords } from '#lib/gear.js';
	import { rise } from '#lib/motion.js';
	import type { PanicCardView, PanicDeck, PanicOutcome } from '#lib/panic.js';
	import Icon from '../Icon.svelte';
	import PanicCard from './PanicCard.svelte';

	let {
		deck,
		start = null,
		reportUrl = '/my/help/report',
		report,
		onselect,
		walkHref
	}: {
		deck: PanicDeck;
		/** The slug of a card to open straight away. */
		start?: string | null;
		/** Where "This fixed it" / "Still broken" is sent. */
		reportUrl?: string;
		/** Replaces the send (tests, or a caller with its own way of logging). */
		report?: (outcome: PanicOutcome) => Promise<{ ok: boolean; message: string }>;
		/** Told which card is open, or null for the list. */
		onselect?: (slug: string | null) => void;
		/** Where "Walk me through it" goes for a card; left out (the live sheet), no button. */
		walkHref?: (slug: string) => string;
	} = $props();

	let picked = $state<string | null>(null);
	// Ticked steps per card, kept while this deck is on screen.
	let tried = $state<Record<string, number[]>>({});
	let asking = $state(false);
	let busy = $state(false);
	let result = $state<{ ok: boolean; message: string; fixed: boolean } | null>(null);
	let pane = $state<HTMLElement>();
	let list = $state<HTMLElement>();
	const uid = $props.id();

	$effect(() => {
		if (start && deck.cards.some((c) => c.slug === start)) {
			picked = start;
			onselect?.(start);
		}
	});

	const card = $derived<PanicCardView | null>(deck.cards.find((c) => c.slug === picked) ?? null);
	const anyDraft = $derived(deck.cards.some((c) => c.draft));
	const mine = $derived(deck.cards.filter((c) => c.job && deck.jobs.includes(c.job)));
	const others = $derived(deck.cards.filter((c) => !mine.includes(c)));
	const groups = $derived(
		[
			{ title: `Your job: ${deck.jobs.map(jobWords).join(' and ')}`, cards: mine },
			{ title: mine.length ? 'Everything else' : 'What is wrong?', cards: others }
		].filter((g) => g.cards.length)
	);

	async function open(slug: string | null) {
		const from = picked;
		picked = slug;
		asking = false;
		result = null;
		onselect?.(slug);
		await tick();
		if (slug) pane?.querySelector<HTMLElement>('h2')?.focus();
		else list?.querySelector<HTMLElement>(`[data-slug="${from}"]`)?.focus();
	}

	function toggle(step: number) {
		if (!card) return;
		const now = tried[card.slug] ?? [];
		tried[card.slug] = now.includes(step) ? now.filter((s) => s !== step) : [...now, step];
	}

	async function send(outcome: PanicOutcome) {
		if (report) return report(outcome);
		try {
			const res = await fetch(reportUrl, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(outcome)
			});
			const body = (await res.json().catch(() => null)) as { message?: string } | null;
			return {
				ok: res.ok,
				message: body?.message ?? 'That did not send. Tell a leader in person.'
			};
		} catch {
			return { ok: false, message: 'No signal, so nothing was logged. Tell a leader after.' };
		}
	}

	async function outcome(fixed: boolean, stopping: boolean) {
		if (!card || busy) return;
		busy = true;
		const steps = tried[card.slug] ?? [];
		const r = await send({
			card: card.slug,
			step: steps.length ? Math.max(...steps) : null,
			fixed,
			stopping
		});
		busy = false;
		asking = false;
		result = { ...r, fixed };
	}
</script>

<div class="deck">
	{#if deck.cards.length === 0}
		<EmptyState title="No help cards yet" icon="bulb">
			A leader adds them under Setup. Until then, grab the leader on duty.
		</EmptyState>
	{:else}
		<div class="cols" class:open={!!card}>
			<nav class="list" aria-label="What is wrong" data-tour="help-cards" bind:this={list}>
				{#if anyDraft}<p class="drafts">Some cards are drafts still being checked.</p>{/if}
				{#each groups as g, gi (g.title)}
					<h2 class="group" id="{uid}-g{gi}">{g.title}</h2>
					<ul aria-labelledby="{uid}-g{gi}">
						{#each g.cards as c (c.slug)}
							<li>
								<button
									type="button"
									class="sym sweep"
									data-slug={c.slug}
									aria-current={c.slug === picked ? 'true' : undefined}
									style:--jobc={c.job ? `var(--${c.job}solid)` : 'var(--sky)'}
									onclick={() => open(c.slug)}
								>
									<span class="words">
										<span class="t">{c.title}</span>
										<span class="j">{jobWords(c.job)}</span>
									</span>
									<Icon name="chevron" size={22} />
								</button>
							</li>
						{/each}
					</ul>
				{/each}
			</nav>

			<div class="pane" bind:this={pane}>
				{#if card}
					{#key card.slug}
						<div class="one" data-tour="help-open" in:rise={{ y: 12 }}>
							<div class="back">
								<Button
									type="button"
									variant="secondary"
									icon="arrow-left"
									onclick={() => open(null)}
								>
									All problems
								</Button>
							</div>
							{#if walkHref}
								<!-- Guided fixes: the same card one step at a time (DESIGN.md "Guided fixes"). -->
								<div class="walk">
									<Button href={walkHref(card.slug)} icon="bulb">Walk me through it</Button>
								</div>
							{/if}
							<PanicCard {card} tried={tried[card.slug] ?? []} ontry={toggle} />

							<section class="end" aria-label="How did it go?">
								{#if result?.ok}
									<p class="done" role="status" in:rise>
										<Icon name={result.fixed ? 'check' : 'alert'} size={26} />
										<span>{result.message}</span>
									</p>
									<Button type="button" size="lg" variant="secondary" onclick={() => open(null)}>
										Back to all problems
									</Button>
								{:else if asking}
									<div class="ask" in:rise>
										<p class="q">Is it stopping you?</p>
										<div class="pair">
											<Button
												type="button"
												size="lg"
												full
												{busy}
												onclick={() => outcome(false, true)}
											>
												Yes, it is stopping me
											</Button>
											<Button
												type="button"
												size="lg"
												full
												variant="secondary"
												disabled={busy}
												onclick={() => outcome(false, false)}
											>
												No, we can carry on
											</Button>
										</div>
										<Button type="button" variant="quiet" onclick={() => (asking = false)}>
											Not yet, keep trying
										</Button>
									</div>
								{:else}
									<div class="pair">
										<Button
											type="button"
											size="lg"
											full
											icon="check"
											{busy}
											onclick={() => outcome(true, false)}
										>
											This fixed it
										</Button>
										<Button
											type="button"
											size="lg"
											full
											variant="danger"
											icon="alert"
											disabled={busy}
											onclick={() => {
												asking = true;
												result = null;
											}}
										>
											Still broken
										</Button>
									</div>
								{/if}
								{#if result && !result.ok}<p class="err" role="alert">{result.message}</p>{/if}
							</section>
						</div>
					{/key}
				{:else}
					<div class="hint">
						<EmptyState title="Pick what is wrong" icon="bulb">
							One thing at a time. The card shows what to try, who to grab and the safe way to carry
							on.
						</EmptyState>
					</div>
				{/if}
			</div>
		</div>
	{/if}
</div>

<style>
	.deck {
		container-type: inline-size;
		min-width: 0;
	}
	.cols {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--gutter);
		align-items: start;
	}
	.list {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		min-width: 0;
	}
	.list ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 18rem), 1fr));
		gap: var(--s-2);
		margin: 0 0 var(--s-3);
		padding: 0;
		list-style: none;
	}
	.list li {
		display: flex;
		min-width: 0;
	}
	.drafts {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.group {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	.sym {
		flex: 1;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		min-width: 0;
		min-height: calc(var(--btn-h-lg) + var(--s-5));
		padding: var(--s-3) var(--s-3) var(--s-3) var(--s-4);
		border: 0;
		border-left: 6px solid var(--jobc);
		border-radius: var(--r-sm);
		background: var(--sf);
		box-shadow: var(--e-1);
		color: var(--ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
		transition:
			background-color var(--dur-2) var(--ease-out),
			box-shadow var(--dur-2) var(--ease-out),
			transform var(--dur-1) var(--press);
	}
	.sym:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.sym[aria-current='true'] {
		background: var(--accbg);
		box-shadow: var(--ring-acc);
	}
	.words {
		display: flex;
		flex-direction: column;
		gap: var(--s-h);
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.t {
		font-size: var(--t-lg);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
	}
	.j {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.pane {
		min-width: 0;
	}
	.one {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
	}
	.end {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		padding-top: var(--s-4);
		border-top: 2px solid var(--ln);
	}
	.ask {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	.q {
		margin: 0;
		font-size: var(--t-lg);
		font-weight: var(--w-bold);
	}
	.pair {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr));
		gap: var(--s-3);
	}
	.done {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		margin: 0;
		padding: var(--s-4);
		border-radius: var(--r-sm);
		background: var(--accbg);
		font-size: var(--t-md);
		font-weight: var(--w-semi);
	}
	.done :global(svg) {
		flex: none;
	}
	.err {
		margin: 0;
		font-weight: var(--w-bold);
		color: var(--bad);
	}
	/* Narrow (a phone, a sheet): the list, or one card, never both. */
	.cols .pane .hint {
		display: none;
	}
	.cols.open .list {
		display: none;
	}
	/* Wide: the list stays on the left and the card opens beside it. */
	@container (min-width: 52rem) {
		.cols {
			grid-template-columns: minmax(16rem, 1fr) minmax(0, 2fr);
		}
		.cols.open .list {
			display: flex;
		}
		.cols .pane .hint {
			display: block;
		}
		.list ul {
			grid-template-columns: minmax(0, 1fr);
		}
		.t {
			font-size: var(--t-md);
		}
		.sym {
			min-height: var(--btn-h-lg);
		}
		.back {
			display: none;
		}
	}
</style>
