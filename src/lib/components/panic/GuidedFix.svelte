<script lang="ts">
	// A guided fix (docs/DESIGN.md "Guided fixes"): one help card worked through a step at a
	// time, for someone mid-service with a phone in one hand. One step in large type, then
	// "Fixed it" and "Still broken, next step". "Fixed it" ends calmly; running out of steps
	// ends at "Grab a leader": the card's own words, then the people that is today (WhoToday), each
	// with a way to reach them. Back is always there. The steps are the card's own, in order
	// (src/lib/guided-fix.ts).
	import { tick } from 'svelte';
	import { fade } from 'svelte/transition';
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import { Badge, Button, StatusChip } from '#lib/components/ui/index.js';
	import { jobWords } from '#lib/gear.js';
	import {
		backStep,
		fixedIt,
		nextStep,
		onLastStep,
		startWalk,
		walkKey,
		walkOutcome,
		type Walk
	} from '#lib/guided-fix.js';
	import { DUR, prefersReducedMotion, rise } from '#lib/motion.js';
	import type { PanicCardView, PanicOutcome } from '#lib/panic.js';
	import Icon from '../Icon.svelte';
	import WhoToday from './WhoToday.svelte';

	let {
		card,
		start = null,
		reportUrl = '/my/help/report',
		countUrl = '/my/help/count',
		exitHref,
		doneHref = '/my'
	}: {
		card: PanicCardView;
		/** A step to start on (1-based), from `?step=`. */
		start?: number | null;
		/** Where "Tell the coordinators" posts a `PanicOutcome` (needs `faults.report`). */
		reportUrl?: string;
		/** Where an ending is counted (counts only). Empty string: count nothing. */
		countUrl?: string;
		/** Where Back goes from the first step: the whole card. */
		exitHref: string;
		/** Where "Done" goes after "Fixed it". */
		doneHref?: string;
	} = $props();

	const total = $derived(card.tries.length);
	// svelte-ignore state_referenced_locally
	let walk = $state<Walk>(startWalk(card.tries.length, start));
	let heading = $state<HTMLElement>();
	let busy = $state(false);
	let told = $state<{ ok: boolean; message: string } | null>(null);
	// Each ending is counted once per visit, however often Back is pressed.
	const counted = new Set<string>();

	const mayTell = $derived(can(page.data.myRoles, 'faults.report'));
	const step = $derived(card.tries[walk.step]);
	const key = $derived(walk.end ? `end-${walk.end}` : `step-${walk.step}`);
	const grabWho = $derived(card.grab.charAt(0).toLowerCase() + card.grab.slice(1));

	// A step slides up a little; under reduced motion it only fades.
	function enter(node: Element) {
		return prefersReducedMotion()
			? fade(node, { duration: DUR.swap })
			: rise(node, { duration: DUR.move, y: 10 });
	}

	async function go(next: Walk) {
		walk = next;
		told = null;
		const k = walkKey(next);
		if (k && countUrl && !counted.has(k)) {
			counted.add(k);
			fetch(countUrl, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ key: k })
			}).catch(() => {});
		}
		await tick();
		heading?.focus();
	}

	function back() {
		const prev = backStep(walk);
		if (prev) go(prev);
	}

	async function tell() {
		const outcome: PanicOutcome | null = walkOutcome(card.slug, walk);
		if (!outcome || busy) return;
		busy = true;
		try {
			const res = await fetch(reportUrl, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(outcome)
			});
			const body = (await res.json().catch(() => null)) as { message?: string } | null;
			told = {
				ok: res.ok,
				message: body?.message ?? 'That did not send. Tell a leader in person.'
			};
		} catch {
			told = { ok: false, message: 'No signal, so nothing was sent. Tell a leader after.' };
		}
		busy = false;
	}
</script>

<div class="gf" style:--jobc={card.job ? `var(--${card.job}solid)` : 'var(--sky)'}>
	<header>
		<p class="kind">
			<Icon name="bulb" size={18} />Walk me through it
		</p>
		<h1 class="title">{card.title}</h1>
		<span class="tags">
			<Badge tone={card.job || 'neutral'} dot>{jobWords(card.job)}</Badge>
			{#if card.draft}<StatusChip state="state-draft-to-check" />{/if}
		</span>
	</header>

	<ol class="pips" aria-hidden="true">
		{#each card.tries as _, i (i)}
			<li
				class:done={i < walk.step || (walk.end === 'grab' && i === walk.step)}
				class:now={i === walk.step && !walk.end}
				class:fixed={i === walk.step && walk.end === 'fixed'}
			></li>
		{/each}
	</ol>

	<section class="stage" aria-label="Guided fix">
		{#key key}
			<div class="face" in:enter>
				{#if !walk.end}
					<p class="count">Step {walk.step + 1} of {total}</p>
					<h2 class="step" tabindex="-1" bind:this={heading}>{step.text}</h2>
					{#if step.guide}
						<a class="guide" href="/wiki/{step.guide.slug}">
							<Icon name="book" size={18} />Guide: {step.guide.title}
						</a>
					{/if}
				{:else if walk.end === 'fixed'}
					<span class="mark ok" aria-hidden="true"><Icon name="check" size={28} stroke={3} /></span>
					<h2 class="end" tabindex="-1" bind:this={heading}>Glad that worked</h2>
					<p class="line">
						Step {walk.step + 1} did it. Carry on with the service.
					</p>
				{:else}
					<span class="mark" aria-hidden="true"><Icon name="team" size={28} /></span>
					<h2 class="end" tabindex="-1" bind:this={heading}>Grab a leader</h2>
					<p class="line">You have tried every step on this card. Now grab {grabWho}.</p>
					<WhoToday job={card.job} lead />
					<div class="box">
						<Icon name="alert" size={24} />
						<p><strong>If all else fails</strong>{card.fallback}</p>
					</div>
				{/if}
			</div>
		{/key}
	</section>

	<div class="actions">
		{#if !walk.end}
			<div class="pair">
				<Button type="button" size="lg" full icon="check" onclick={() => go(fixedIt(walk))}>
					Fixed it
				</Button>
				<Button
					type="button"
					size="lg"
					full
					variant="secondary"
					iconEnd="arrow-right"
					onclick={() => go(nextStep(walk, total))}
				>
					{onLastStep(walk, total) ? 'Still broken' : 'Still broken, next step'}
				</Button>
			</div>
		{:else}
			<div class="pair">
				{#if walk.end === 'fixed'}
					<Button href={doneHref} size="lg" full icon="check">Done</Button>
				{:else}
					<Button href="/my/help" size="lg" full icon="bulb" variant="secondary">
						Something's wrong?
					</Button>
				{/if}
				{#if mayTell && !told?.ok}
					<Button type="button" size="lg" full variant="secondary" {busy} onclick={tell}>
						{walk.end === 'fixed' ? 'Tell the leaders what happened' : 'Log it for the leaders'}
					</Button>
				{/if}
			</div>
			{#if told}
				<p class="told" class:bad={!told.ok} role={told.ok ? 'status' : 'alert'}>
					<Icon name={told.ok ? 'check' : 'alert'} size={20} />{told.message}
				</p>
			{/if}
		{/if}

		<div class="back">
			{#if walk.end || walk.step > 0}
				<Button type="button" variant="quiet" icon="arrow-left" onclick={back}>
					{walk.end ? 'Back to the last step' : 'Previous step'}
				</Button>
			{:else}
				<Button href={exitHref} variant="quiet" icon="arrow-left">See the whole card</Button>
			{/if}
		</div>
	</div>
</div>

<style>
	.gf {
		display: flex;
		flex-direction: column;
		gap: var(--s-5);
		max-width: 44rem;
		width: 100%;
		margin-inline: auto;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	header {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		padding-left: var(--s-4);
		border-left: 6px solid var(--jobc);
	}
	.kind {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	.title {
		margin: 0;
		font-size: var(--t-lg);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
	}
	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}

	/* Where you are, as a row of pips; the words "Step 2 of 5" say it too. */
	.pips {
		display: flex;
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.pips li {
		flex: 1;
		height: 6px;
		border-radius: var(--r-hair);
		background: var(--ln2);
		transition: background-color var(--dur-swap) ease;
	}
	.pips li.done {
		background: var(--ink3);
	}
	.pips li.now,
	.pips li.fixed {
		background: var(--acc);
	}

	.stage {
		min-height: 12rem;
	}
	.face {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	.count {
		margin: 0;
		font-size: var(--t-base);
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	.step,
	.end {
		margin: 0;
		font-size: var(--t-2xl);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
		outline-offset: 4px;
	}
	.step:focus:not(:focus-visible),
	.end:focus:not(:focus-visible) {
		outline: none;
	}
	.guide {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: 44px;
		align-self: flex-start;
		font-weight: var(--w-semi);
	}
	.mark {
		display: grid;
		place-items: center;
		width: 3.25rem;
		height: 3.25rem;
		border-radius: 50%;
		background: var(--sf2);
		color: var(--ink);
	}
	.mark.ok {
		background: var(--accbg);
		color: var(--acc);
	}
	.line {
		margin: 0;
		font-size: var(--t-md);
		line-height: var(--lh-body);
	}
	.box {
		display: flex;
		gap: var(--s-3);
		align-items: flex-start;
		padding: var(--s-4);
		border-radius: var(--r-sm);
		background: var(--sf2);
	}
	.box p {
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
	}

	.actions {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	.pair {
		display: grid;
		gap: var(--s-3);
	}
	@media (min-width: 480px) {
		.pair {
			grid-template-columns: 1fr 1fr;
		}
	}
	.told {
		display: flex;
		align-items: flex-start;
		gap: var(--s-2);
		margin: 0;
	}
	.told.bad {
		color: var(--warn);
	}
	.back {
		display: flex;
	}
</style>
