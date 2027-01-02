<script lang="ts">
	// "Something's wrong": a list of symptoms (the viewer's own job first) and one open card,
	// with "This fixed it" / "Still broken" at the end, which logs a fault with the card and
	// the step reached. Self-contained on purpose, so the live Sunday mode can put it in a
	// Sheet without changes: it takes a deck from loadPanicDeck, posts to its own endpoint and
	// lays out by the width of its box, not the window (docs/DESIGN.md "Panic cards").
	// Two props are the help door's only (`/my/help`): `foldOthers` (the cards for other jobs
	// fold under one row) and `dockOutcome` (under 1024px the outcome lives in the docked bar).
	// `names` draws who "Who to grab" is today (WhoToday): on the card, after "Still broken", and with
	// no card open under the list (beside it on a computer), for a problem that is not on it.
	// The card asked for is open from the first paint; `startWide` is the one a computer opens with.
	import { onMount, tick, untrack } from 'svelte';
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import { ActionBar, Button, EmptyState } from '#lib/components/ui/index.js';
	import { jobWords as cardJob } from '#lib/gear.js';
	import { expand, prefersReducedMotion, rise } from '#lib/motion.js';
	import type { PanicCardView, PanicDeck, PanicOutcome } from '#lib/panic.js';
	import Icon from '../Icon.svelte';
	import PanicCard from './PanicCard.svelte';
	import WhoToday from './WhoToday.svelte';

	let {
		deck,
		start = null,
		startWide = null,
		reportUrl = '/my/help/report',
		report,
		onselect,
		walkHref,
		foldOthers = false,
		dockOutcome = false,
		mapInNewTab = false,
		names = false
	}: {
		/** Name the people a card's "Who to grab" means today. Only for a viewer with `gear.read`
		 *  on the booth's cards: the band's cards have no such list. */
		names?: boolean;
		/** "Show on the map" opens a new tab (the live sheet). */
		mapInNewTab?: boolean;
		deck: PanicDeck;
		/** The slug of a card to open straight away. */
		start?: string | null;
		/** With no `start`: the card a computer opens with, so its right half is never empty. Drawn
		 *  by the server too, and hidden on a phone, where an open card takes the screen. */
		startWide?: string | null;
		/** Where "This fixed it" / "Still broken" is sent. */
		reportUrl?: string;
		/** Replaces the send (tests, or a caller with its own way of logging). */
		report?: (outcome: PanicOutcome) => Promise<{ ok: boolean; message: string }>;
		/** Told which card is open, or null for the list. */
		onselect?: (slug: string | null) => void;
		/** Where "Walk me through it" goes for a card; left out (the live sheet), no button. */
		walkHref?: (slug: string) => string;
		/** Cards outside the viewer's jobs and "Any job" fold under "Other jobs, n"; own-job
		 *  cards are compact rows. The help door only. */
		foldOthers?: boolean;
		/** Under 1024px, while a card is open, the outcome pair and "Is it stopping you?" sit in
		 *  the one docked action bar. The help door only, never inside a sheet. */
		dockOutcome?: boolean;
	} = $props();

	const known = (slug: string | null) =>
		slug && deck.cards.some((c) => c.slug === slug) ? slug : null;
	let picked = $state(untrack(() => known(start) ?? known(startWide)));
	/** The open card opened itself (`startWide`): a phone shows the list as if none were. */
	let auto = $state(untrack(() => !known(start) && !!known(startWide)));
	// Ticked steps per card, kept while this deck is on screen.
	let tried = $state<Record<string, number[]>>({});
	let asking = $state(false);
	let busy = $state(false);
	let result = $state<{ ok: boolean; message: string; fixed: boolean } | null>(null);
	let showOthers = $state(false);
	let pane = $state<HTMLElement>();
	let list = $state<HTMLElement>();
	let end = $state<HTMLElement>();
	const uid = $props.id();

	$effect(() => {
		if (start && deck.cards.some((c) => c.slug === start)) {
			picked = start;
			auto = false;
			onselect?.(start);
		}
	});
	onMount(() => {
		if (!auto || window.matchMedia('(min-width: 1024px)').matches) return;
		picked = null;
		auto = false;
	});

	const card = $derived<PanicCardView | null>(deck.cards.find((c) => c.slug === picked) ?? null);
	// Only the people who write the cards hear that some are drafts (flow audit 2026-12-11).
	const anyDraft = $derived(
		can(page.data.myRoles ?? [], 'panic.edit') && deck.cards.some((c) => c.draft)
	);
	const mine = $derived(deck.cards.filter((c) => c.job && deck.jobs.includes(c.job)));
	// Folding: "Any job" cards ride with your own; only a viewer who has jobs folds the rest.
	const folding = $derived(foldOthers && deck.jobs.length > 0);
	const own = $derived(folding ? deck.cards.filter((c) => !c.job || mine.includes(c)) : mine);
	const folded = $derived(folding ? deck.cards.filter((c) => !own.includes(c)) : []);
	/** Which jobs are in the fold: somebody on the slides who hears nothing looks for "Sound". */
	const foldedJobs = $derived(
		[...new Set(folded.flatMap((c) => (c.job ? [cardJob(c.job)] : [])))].join(', ')
	);
	const others = $derived(folding ? [] : deck.cards.filter((c) => !own.includes(c)));
	const groups = $derived(
		[
			{ title: `Your job: ${deck.jobs.map(cardJob).join(' and ')}`, cards: own },
			{ title: own.length ? 'Everything else' : 'What is wrong?', cards: others }
		].filter((g) => g.cards.length)
	);
	// A card opened from a link keeps its own row in view.
	$effect(() => {
		if (picked && folded.some((c) => c.slug === picked)) showOthers = true;
	});

	async function open(slug: string | null) {
		const from = picked;
		picked = slug;
		auto = false;
		asking = false;
		result = null;
		onselect?.(slug);
		await tick();
		if (slug) pane?.querySelector<HTMLElement>('h2')?.focus();
		else list?.querySelector<HTMLElement>(`[data-slug="${from}"]`)?.focus();
	}

	// The pressed button goes away with the answer, and the focus with it: give it to the answer. On a
	// phone "Not yet, keep trying" puts that part away as well: then to the card's own heading.
	async function keepFocus() {
		await tick();
		const lost = () => document.activeElement === document.body;
		if (lost()) end?.focus({ preventScroll: true });
		if (lost()) pane?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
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
		// On a phone the outcome was pressed in the docked bar, which goes with the answer: bring the
		// answer, and who to grab now, to where the person is looking.
		await keepFocus();
		end?.scrollIntoView({
			block: 'nearest',
			behavior: prefersReducedMotion() ? 'auto' : 'smooth'
		});
	}

	function ask(on: boolean) {
		asking = on;
		if (on) result = null;
		void keepFocus();
	}
</script>

{#snippet today()}
	{#if card}<WhoToday job={card.job} stay={mapInNewTab} />{/if}
{/snippet}

{#snippet row(c: PanicCardView)}
	<li>
		<button
			type="button"
			class="sym sweep"
			class:compact={foldOthers}
			data-slug={c.slug}
			aria-current={c.slug === picked ? 'true' : undefined}
			style:--jobc={c.job ? `var(--${c.job}solid)` : 'var(--sky)'}
			onclick={() => open(c.slug)}
		>
			<span class="words">
				<span class="t">{c.title}</span>
				{#if c.job}<span class="j">{cardJob(c.job)}</span>{/if}
			</span>
			<Icon name="chevron" size={22} />
		</button>
	</li>
{/snippet}

<div class="deck">
	{#if deck.cards.length === 0}
		<EmptyState title="No help cards yet" icon="bulb">
			A leader writes them. Until then, grab the leader on duty.
		</EmptyState>
	{:else}
		<div class="cols" class:open={!!card && !auto} class:auto>
			<nav class="list" aria-label="What is wrong" data-tour="help-cards" bind:this={list}>
				{#if anyDraft}
					<p class="drafts">
						Some cards are drafts nobody has checked yet.
						{#if foldOthers}<a href="/my/help?view=manage">Check them</a>{/if}
					</p>
				{/if}
				{#each groups as g, gi (g.title)}
					<h2 class="group" id="{uid}-g{gi}">{g.title}</h2>
					<ul aria-labelledby="{uid}-g{gi}">
						{#each g.cards as c (c.slug)}{@render row(c)}{/each}
					</ul>
				{/each}
				{#if folded.length}
					<button
						type="button"
						class="more"
						aria-expanded={showOthers}
						aria-controls="{uid}-others"
						onclick={() => (showOthers = !showOthers)}
					>
						<span class="words">
							<span class="t">Other jobs, {folded.length}</span>
							{#if foldedJobs}<span class="j">{foldedJobs}</span>{/if}
						</span>
						<span class="chev" class:on={showOthers}><Icon name="chevron" size={22} /></span>
					</button>
					{#if showOthers}
						<ul id="{uid}-others" class="fold" aria-label="Other jobs" transition:expand>
							{#each folded as c (c.slug)}{@render row(c)}{/each}
						</ul>
					{/if}
				{/if}
			</nav>

			<div class="pane" bind:this={pane}>
				{#if card}
					{#key card.slug}
						<div class="one" data-tour="help-open" in:rise={{ y: 12 }}>
							<div class="top">
								<div class="back">
									<Button
										type="button"
										variant="quiet"
										icon="arrow-left"
										onclick={() => open(null)}
									>
										All problems
									</Button>
								</div>
								{#if walkHref}
									<!-- Guided fixes: the same card one step at a time (DESIGN.md "Guided fixes"). -->
									<div class="walk">
										<Button href={walkHref(card.slug)} icon="bulb" variant="secondary">
											Walk me through it
										</Button>
									</div>
								{/if}
							</div>
							<PanicCard
								{card}
								tried={tried[card.slug] ?? []}
								ontry={toggle}
								{mapInNewTab}
								who={names ? today : undefined}
							/>

							<section
								bind:this={end}
								tabindex="-1"
								class="end"
								class:idle={dockOutcome && !asking && !result}
								aria-label="How did it go?"
							>
								{#if result?.ok}
									<p class="done" role="status" in:rise>
										<Icon name={result.fixed ? 'check' : 'alert'} size={26} />
										<span>{result.message}</span>
									</p>
									{#if names && !result.fixed}
										<div class="again"><WhoToday job={card.job} stay={mapInNewTab} lead /></div>
									{/if}
									<Button type="button" size="lg" variant="secondary" onclick={() => open(null)}>
										Back to all problems
									</Button>
								{:else if asking}
									<div class="ask" in:rise>
										<div class="askq" class:inline-only={dockOutcome}>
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
										</div>
										<Button type="button" variant="quiet" onclick={() => ask(false)}>
											Not yet, keep trying
										</Button>
									</div>
								{:else}
									<div class="pair" class:inline-only={dockOutcome}>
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
											variant="secondary"
											icon="arrow-right"
											disabled={busy}
											onclick={() => ask(true)}
										>
											Still broken
										</Button>
									</div>
								{/if}
								{#if result && !result.ok}<p class="err" role="alert">{result.message}</p>{/if}
							</section>
						</div>
					{/key}
				{/if}
				{#if !card || auto}
					{#if !card}
						<div class="hint">
							<EmptyState title="Pick what is wrong" icon="bulb">
								One thing at a time. The card shows what to try, who to grab and the safe way to
								carry on.
							</EmptyState>
						</div>
					{/if}
					{#if names}
						<div class="somebody">
							<WhoToday job="" title="Or ask somebody" stay={mapInNewTab} />
						</div>
					{/if}
				{/if}
			</div>
		</div>
		{#if dockOutcome && card && !auto && !result?.ok}
			<!-- Under 1024px the outcome lives in the docked bar; from 1024px the card holds it. -->
			<ActionBar
				desktop="hide"
				label="How did it go?"
				note={asking ? 'Is it stopping you?' : undefined}
				primary={asking
					? { label: 'Yes, it is stopping me', busy, onclick: () => outcome(false, true) }
					: { label: 'This fixed it', icon: 'check', busy, onclick: () => outcome(true, false) }}
				secondary={asking
					? { label: 'No, we can carry on', disabled: busy, onclick: () => outcome(false, false) }
					: { label: 'Still broken', disabled: busy, onclick: () => ask(true) }}
			/>
		{/if}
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
	/* The help door's phone rows: the title, the job edge, the chevron, nothing taller. */
	.sym.compact {
		min-height: var(--btn-h-lg);
		padding-block: var(--s-2);
	}
	.sym.compact .t,
	.more .t {
		font-size: var(--t-md);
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
	/* Plain titles; the open problem is the one bold (the calmer hub). */
	.t {
		font-size: var(--t-lg);
		font-weight: var(--w-regular);
		line-height: var(--lh-head);
	}
	.sym[aria-current='true'] .t {
		font-weight: var(--w-semi);
	}
	.j {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	/* "Other jobs, 12": one quiet row that opens the rest in place. */
	.more {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		min-height: var(--btn-h-lg);
		padding: var(--s-2) var(--s-3) var(--s-2) var(--s-4);
		border: 1px dashed var(--ln);
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink2);
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.more:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.chev {
		display: inline-flex;
		transition: transform var(--dur-2) var(--ease-out);
	}
	.chev.on {
		transform: rotate(90deg);
	}
	@media (prefers-reduced-motion: reduce) {
		.chev {
			transition: none;
		}
	}
	.pane {
		min-width: 0;
	}
	.one {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
	}
	/* The way back and the walk share one row; they wrap only when they must. */
	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
	}
	.end {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		padding-top: var(--s-4);
		border-top: 2px solid var(--ln);
	}
	.end:focus:not(:focus-visible) {
		outline: none;
	}
	.ask {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	.askq {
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
	/* With the docked bar (dockOutcome) the pair lives there under 1024px. */
	@media (max-width: 1023.98px) {
		.inline-only {
			display: none;
		}
		.end.idle {
			display: none;
		}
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
	/* The card a computer opens with, before the script knows the width: a phone never sees it. */
	@media (max-width: 1023.98px) {
		.cols.auto .one {
			display: none;
		}
		.cols.auto .sym[aria-current='true'] {
			background: var(--sf);
			box-shadow: var(--e-1);
		}
		.cols.auto .sym[aria-current='true'] .t {
			font-weight: var(--w-regular);
		}
	}
	@media (min-width: 1024px) {
		.cols.auto .somebody {
			display: none;
		}
	}
	.somebody {
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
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
		/* The card's own list of names is right above it here. */
		.again {
			display: none;
		}
	}
</style>
