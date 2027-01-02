<script lang="ts" module>
	/** One part of a practice screen, in the words a volunteer needs. */
	export interface WalkPart<K extends string = string> {
		/** The same key as the part's `data-region` (or a control's `data-control`) in the picture. */
		key: K;
		name: string;
		what: string;
		/** When you use it on a Sunday. */
		sunday: string;
		/** The key on the real computer that does the same. */
		keys?: string;
		/** When to leave it alone. */
		careful?: string;
		/** What it looks like when something is not right with it. */
		wrong?: string;
	}
	/** Picks a part; `false` leaves the page where it is (arrow keys inside a list). */
	export type WalkPick<K extends string = string> = (key: K, bringIt?: boolean) => Promise<void>;
</script>

<script lang="ts" generics="K extends string">
	// Explore for the practice screens (DESIGN.md "Trainers", "Explore"): the picture with one part
	// lit, that part's words with Previous and Next, and the list of every part, which is the
	// keyboard and screen-reader path (arrow keys, Home and End). The last part ends in the next way
	// to use the screen (Try it). The sound desk and the panels bring a list of their own.
	// From 1024px the words sit beside the picture. Below that they dock above the tab bar and each
	// press brings its part into the room over them: a part and its words used to be a screen and a
	// half apart on a phone, never both in view. Before Start the phone's picture is in full colour
	// and the card only says what this is.
	import { onMount, tick, type Snippet } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { page } from '$app/state';
	import { Button } from '#lib/components/ui/index.js';
	import { prefersReducedMotion } from '#lib/motion.js';
	import { modeHrefs } from '#lib/trainers.js';
	import Icon from '../Icon.svelte';

	let {
		parts,
		lit = $bindable(parts[0].key),
		noun = 'part',
		asked = false,
		end,
		onshow,
		picture,
		list
	}: {
		parts: readonly WalkPart<K>[];
		/** The part showing. */
		lit?: K;
		/** What one of them is called here. */
		noun?: string;
		/** A link named the part (`?c=`): no Start first, and a phone goes straight to it. */
		asked?: boolean;
		/** Where the last part leads; Try it when nothing else is said. */
		end?: { href: string; label: string };
		onshow?: (key: K) => void;
		/** The practice screen: the part to light, and a way for a tap on it to pick a part. */
		picture: Snippet<[lit: K, pick: WalkPick<K>]>;
		/** A list of its own, under the picture on a wide screen, for more parts than a column holds. */
		list?: Snippet<[lit: K, pick: WalkPick<K>]>;
	} = $props();

	/** A phone waits for Start; a wide screen has the first part's words beside it from the off. */
	// svelte-ignore state_referenced_locally
	let going = $state(asked);
	const seen = new SvelteSet<K>();

	const index = $derived(
		Math.max(
			0,
			parts.findIndex((p) => p.key === lit)
		)
	);
	const part = $derived(parts[index]);
	const last = $derived(index === parts.length - 1);
	const next = $derived(end ?? modeHrefs(page.url).find((m) => m.id === 'try')!);

	let frame = $state<HTMLElement>();
	let card = $state<HTMLElement>();
	let row = $state<HTMLElement>();

	async function show(i: number, bringIt = true) {
		const held = card?.contains(document.activeElement);
		seen.add(part.key);
		lit = parts[(i + parts.length) % parts.length].key;
		going = true;
		onshow?.(lit);
		await tick();
		// The button just pressed can be gone (Start, Previous at the first part, Next at the last):
		// the keyboard goes to the main one in its place.
		if (held && !document.activeElement?.closest('.step'))
			row?.querySelector<HTMLElement>(':scope > :last-child')?.focus({ preventScroll: true });
		if (bringIt) bring();
	}
	/** From here up the words sit beside the picture. */
	const beside = () => matchMedia('(min-width: 1024px)').matches;
	const pick: WalkPick<K> = async (key, bringIt = true) => {
		const i = parts.findIndex((p) => p.key === key);
		// Beside a list the words are in sight already, so a press in it never moves the page.
		if (i >= 0) await show(i, bringIt && !beside());
	};
	onMount(() => {
		if (asked) bring();
	});

	/**
	 * While the words stay in sight (docked, or beside a long list): scroll no further than it takes
	 * to see the lit part with them.
	 */
	function bring() {
		if (!card || getComputedStyle(card).position !== 'sticky') return;
		// The frame already keeps its top bar and tab bar clear (scroll-padding); the card is ours.
		const page = getComputedStyle(document.documentElement);
		const top = parseFloat(page.scrollPaddingTop) || 0;
		const tabs = parseFloat(page.scrollPaddingBottom) || 0;
		const gap = 12;
		const wide = beside();
		const foot =
			gap + (wide ? tabs : card.offsetHeight + parseFloat(getComputedStyle(card).bottom));
		const room = innerHeight - top - gap - foot;
		// A part can be marked more than once, from the most there is to see to the exact spot: the
		// first that fits the room. In 3D the whole view is the place: the model turns by itself.
		const marks = [
			...(frame?.querySelectorAll<HTMLElement>(
				`[data-region="${part.key}"], [data-control="${part.key}"]`
			) ?? [])
		];
		const at =
			marks.find((m) => m.offsetHeight <= room) ??
			marks.at(-1) ??
			frame?.querySelector<HTMLElement>('canvas');
		if (!at || !frame) return;
		const r = at.getBoundingClientRect();
		const over = r.top - top - gap;
		const under = r.bottom - (innerHeight - foot);
		let by = over < 0 || r.height > room ? over : Math.max(0, under);
		// Past the picture's end the card comes to rest and its foot moves with the words: stop
		// short of that, so Next keeps its place under the thumb.
		if (!wide) by = Math.min(by, frame.getBoundingClientRect().bottom - (innerHeight - foot));
		const behavior = prefersReducedMotion() ? 'auto' : 'smooth';
		scrollBy({ top: by, behavior });
		// A panel wider than the screen scrolls sideways inside its own box.
		for (let box = at.parentElement; box && box !== frame; box = box.parentElement) {
			if (box.scrollWidth <= box.clientWidth) continue;
			const b = box.getBoundingClientRect();
			box.scrollBy({ left: r.left + r.width / 2 - b.left - b.width / 2, behavior });
		}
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
		const row = e.currentTarget;
		// The focus moves down the list, so the page stays with the list.
		await show(to[e.key], false);
		row.querySelectorAll<HTMLButtonElement>('button')[index]?.focus();
	}
</script>

<div class="walk" class:listed={!!list} class:waiting={!going}>
	<div class="picture" bind:this={frame}>{@render picture(part.key, pick)}</div>

	<section class="words" aria-label="One {noun} at a time" bind:this={card}>
		<p aria-live="polite" class="visually-hidden">{going ? `${part.name}: ${part.what}` : ''}</p>
		<div class="intro">
			<div>
				<h2>Look round, one {noun} at a time</h2>
				<p>{parts.length} {noun}s: what each one does, and when you use it on a Sunday.</p>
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
				{#if part.wrong}
					<div>
						<dt><Icon name="help" size={16} /> When it looks wrong</dt>
						<dd>{part.wrong}</dd>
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
					<Button href={next.href} iconEnd="arrow-right">{next.label}</Button>
				{:else}
					<Button iconEnd="arrow-right" onclick={() => show(index + 1)}>Next</Button>
				{/if}
			</div>
		</div>
	</section>

	{#if list}
		<div class="all">{@render list(part.key, pick)}</div>
	{:else}
		<nav class="all" aria-labelledby="walk-all">
			<h2 id="walk-all">All {parts.length} {noun}s</h2>
			<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
			<ol onkeydown={listKey}>
				{#each parts as p, i (p.key)}
					{@const done = seen.has(p.key) && i !== index}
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
	{/if}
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
		/* A long list runs under the picture, and the words stay in sight beside both. */
		.listed {
			grid-template-areas: 'picture words' 'all words';
		}
		.listed > .picture {
			grid-area: picture;
		}
		.listed > .all {
			grid-area: all;
			align-self: start;
		}
		.listed > .words {
			grid-area: words;
			align-self: start;
			position: sticky;
			top: calc(var(--rail-top) + var(--s-4));
		}
		/* The buttons come first here: under words that are longer for one part than the next, Next
		   moved away from the mouse at every press. */
		.step {
			order: -1;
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
	nav h2 {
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
