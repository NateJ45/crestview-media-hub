<script lang="ts" module>
	/** One part of a practice screen, in the words a volunteer needs. */
	export interface WalkPart<K extends string = string> {
		/** The same key as the part's `data-region` in the picture. */
		key: K;
		name: string;
		what: string;
		/** When you use it on a Sunday. */
		sunday: string;
		/** The key on the real computer that does the same. */
		keys?: string;
		/** When to leave it alone. */
		careful?: string;
	}
</script>

<script lang="ts" generics="K extends string">
	// Explore for the practice screens (DESIGN.md "Trainers", "Explore"): the picture with one part
	// lit, that part's words with Previous and Next, and the list of every part, which is the
	// keyboard and screen-reader path (arrow keys, Home and End). The last part ends in Try it.
	// From 1024px the words sit beside the picture. Below that they dock above the tab bar and each
	// press brings its part into the room over them: a part and its words used to be a screen and a
	// half apart on a phone, never both in view. Before Start the phone's picture is in full colour
	// and the card only says what this is.
	import { tick, type Snippet } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { page } from '$app/state';
	import { Button } from '#lib/components/ui/index.js';
	import { prefersReducedMotion } from '#lib/motion.js';
	import { modeHrefs } from '#lib/trainers.js';
	import Icon from '../Icon.svelte';

	let {
		parts,
		picture
	}: {
		parts: readonly WalkPart<K>[];
		/** The practice screen: the part to light, and a way for a tap on it to pick a part. */
		picture: Snippet<[lit: K, pick: (key: K) => void]>;
	} = $props();

	let index = $state(0);
	/** A phone waits for Start; a wide screen has the first part's words beside it from the off. */
	let going = $state(false);
	const seen = new SvelteSet<number>();

	const part = $derived(parts[Math.min(index, parts.length - 1)]);
	const last = $derived(index === parts.length - 1);
	const tryIt = $derived(modeHrefs(page.url).find((m) => m.id === 'try')!);

	let frame = $state<HTMLElement>();
	let card = $state<HTMLElement>();
	let row = $state<HTMLElement>();

	async function show(i: number, bringIt = true) {
		const held = card?.contains(document.activeElement);
		seen.add(index);
		index = (i + parts.length) % parts.length;
		going = true;
		await tick();
		// The button just pressed can be gone (Start, Previous at the first part, Next at the last):
		// the keyboard goes to the main one in its place.
		if (held && !document.activeElement?.closest('.step'))
			row?.querySelector<HTMLElement>(':scope > :last-child')?.focus({ preventScroll: true });
		if (bringIt) bring();
	}
	const pick = (key: K) => void show(parts.findIndex((p) => p.key === key));

	/** While the words are docked: scroll no further than it takes to see the lit part above them. */
	function bring() {
		if (!card || getComputedStyle(card).position !== 'sticky') return;
		const lit = frame?.querySelector<HTMLElement>(`[data-region="${part.key}"]`);
		if (!lit) return;
		// The frame already keeps its top bar and tab bar clear (scroll-padding); the card is ours.
		const page = getComputedStyle(document.documentElement);
		const top = parseFloat(page.scrollPaddingTop) || 0;
		const tabs = parseFloat(page.scrollPaddingBottom) || 0;
		const gap = 12;
		const foot = card.offsetHeight + parseFloat(getComputedStyle(card).bottom) + gap;
		lit.style.scrollMarginBlock = `${gap}px ${foot - tabs}px`;
		lit.scrollIntoView({
			block: lit.offsetHeight <= innerHeight - top - gap - foot ? 'nearest' : 'start',
			behavior: prefersReducedMotion() ? 'auto' : 'smooth'
		});
	}

	async function listKey(e: KeyboardEvent & { currentTarget: HTMLElement }) {
		const to: Record<string, number> = {
			ArrowDown: index + 1,
			ArrowRight: index + 1,
			ArrowUp: index - 1,
			ArrowLeft: index - 1,
			Home: 0,
			End: parts.length - 1
		};
		if (!(e.key in to)) return;
		e.preventDefault();
		const list = e.currentTarget;
		// The focus moves down the list, so the page stays with the list.
		await show(to[e.key], false);
		list.querySelectorAll<HTMLButtonElement>('button')[index]?.focus();
	}
</script>

<div class="walk" class:waiting={!going}>
	<div class="picture" bind:this={frame}>{@render picture(part.key, pick)}</div>

	<section class="words" aria-label="One part at a time" bind:this={card}>
		<p aria-live="polite" class="visually-hidden">{going ? `${part.name}: ${part.what}` : ''}</p>
		<div class="intro">
			<div>
				<h2>Look round, one part at a time</h2>
				<p>{parts.length} parts: what each one does, and when you use it on a Sunday.</p>
			</div>
			<Button iconEnd="arrow-right" onclick={() => show(0)}>Start</Button>
		</div>
		<div class="about">
			<div class="head">
				<h2>{part.name}</h2>
				<p class="count">{index + 1} of {parts.length}</p>
			</div>
			<dl>
				<div class="what">
					<dt><Icon name="info" size={16} /> What it does</dt>
					<dd>{part.what}</dd>
				</div>
				<div>
					<dt><Icon name="calendar" size={16} /> On a Sunday</dt>
					<dd>{part.sunday}</dd>
				</div>
				{#if part.keys}
					<div>
						<dt><Icon name="slides" size={16} /> Key</dt>
						<dd>{part.keys}</dd>
					</div>
				{/if}
				{#if part.careful}
					<div class="careful">
						<dt><Icon name="lock" size={16} /> Careful</dt>
						<dd>{part.careful}</dd>
					</div>
				{/if}
			</dl>
			<div class="step" bind:this={row}>
				{#if index > 0}
					<Button variant="secondary" icon="arrow-left" onclick={() => show(index - 1)}>
						Previous
					</Button>
				{/if}
				{#if last}
					<Button href={tryIt.href} iconEnd="arrow-right">{tryIt.label}</Button>
				{:else}
					<Button iconEnd="arrow-right" onclick={() => show(index + 1)}>Next</Button>
				{/if}
			</div>
		</div>
	</section>

	<nav class="all" aria-labelledby="walk-all">
		<h2 id="walk-all">All {parts.length} parts</h2>
		<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
		<ol onkeydown={listKey}>
			{#each parts as p, i (p.key)}
				{@const done = seen.has(i) && i !== index}
				<li>
					<button
						type="button"
						aria-current={i === index ? 'true' : undefined}
						tabindex={i === index ? 0 : -1}
						onclick={() => show(i)}
					>
						<span class="n" class:done aria-hidden="true">
							{#if done}<Icon name="check" size={14} stroke={2.4} />{:else}{i + 1}{/if}
						</span>
						<span>
							{p.name}{#if done}<span class="visually-hidden">, looked at</span>{/if}
						</span>
					</button>
				</li>
			{/each}
		</ol>
	</nav>
</div>

<style>
	/* A column, not a grid: a docked card can only leave its own row in one (sticky keeps to the
	   grid area). */
	.walk {
		display: flex;
		flex-direction: column;
		gap: var(--gutter);
	}
	.picture,
	.all {
		min-width: 0;
	}
	@media (min-width: 1024px) {
		.walk {
			display: grid;
			grid-template-columns: minmax(0, 1fr) minmax(18rem, 22rem);
			grid-template-rows: auto 1fr;
		}
		.picture {
			grid-row: 1 / span 2;
		}
	}
	.words {
		padding: var(--s-4);
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--card);
	}
	h2 {
		margin: 0;
		font-size: var(--t-lg);
		line-height: var(--lh-head);
	}
	.intro {
		display: none;
	}
	.about {
		display: grid;
		gap: var(--s-3);
	}
	.head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--s-3);
	}
	.count {
		flex: none;
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	dl {
		display: grid;
		gap: var(--s-3);
		margin: 0;
	}
	dt {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
	}
	dd {
		margin: 0;
	}
	.careful {
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-xs);
		background: var(--warnbg);
	}
	/* The main button keeps its place under the thumb, whether or not there is a way back. */
	.step {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: var(--s-2);
	}
	.step > :global(:only-child) {
		grid-column: 1 / -1;
	}
	.all h2 {
		margin-bottom: var(--s-2);
		font-size: var(--t-base);
	}
	ol {
		display: grid;
		gap: var(--s-h);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	ol button {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		width: 100%;
		min-height: var(--tap);
		padding: var(--s-1h) var(--s-3);
		border: 0;
		border-radius: var(--r-sm);
		background: none;
		color: var(--ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	@media (hover: hover) {
		ol button:hover {
			background: var(--sf2);
		}
	}
	ol button[aria-current] {
		background: var(--accbg);
		font-weight: var(--w-bold);
	}
	.n {
		display: grid;
		place-items: center;
		flex: none;
		width: var(--s-6);
		height: var(--s-6);
		border-radius: var(--r-pill);
		background: var(--sf2);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
	}
	.n.done {
		background: var(--okbg);
		color: var(--ok);
	}

	/* A phone or a tablet: the words in as few lines as they need, each with its lead-in. */
	@media (max-width: 1023.98px) {
		.about,
		dl {
			gap: var(--s-2);
		}
		dt,
		dd {
			display: inline;
		}
		dt {
			color: var(--ink);
			font-size: inherit;
		}
		dt::after {
			content: ':';
		}
		dt :global(svg) {
			display: none;
		}
		.what dt {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
	}
	/* Before Start: the whole picture in its own colours, and one line on what this is. */
	@media (max-width: 1023.98px) and (scripting: enabled) {
		.waiting .about {
			display: none;
		}
		.waiting .intro {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			justify-content: space-between;
			gap: var(--s-3) var(--s-6);
		}
		.intro p {
			margin: var(--s-1) 0 0;
			color: var(--ink2);
		}
		.intro > :global(.btn) {
			flex: 1 0 auto;
		}
		.waiting .picture :global([data-region]) {
			--own-shadow: none;
			box-shadow: none;
			outline-color: transparent;
			filter: none;
		}
	}
	/* Docked while the picture is on the screen, at rest under it after that. Too many words for a
	   small screen scroll inside the card, with the buttons still at its foot. */
	@media (max-width: 1023.98px) and (min-height: 480px) and (scripting: enabled) {
		.words {
			position: sticky;
			z-index: 2;
			bottom: calc(var(--tabbar-h) + env(safe-area-inset-bottom) + var(--s-2));
			max-height: 55dvh;
			padding: var(--s-3) var(--s-3) 0;
			overflow-y: auto;
			/* The second one fills the strip down to the tab bar, where cut rows showed through. */
			--own-shadow: var(--e-2), 0 var(--s-2) 0 var(--bg);
			box-shadow: var(--own-shadow);
		}
		.step,
		.intro {
			padding-bottom: var(--s-3);
		}
		.step {
			position: sticky;
			bottom: 0;
			background: var(--card);
		}
	}
</style>
