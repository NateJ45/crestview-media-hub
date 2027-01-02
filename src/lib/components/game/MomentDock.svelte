<script lang="ts">
	// The one reserved spot for a moment (a level, a badge, new thanks): docs/DESIGN.md "One
	// overlay at a time". A compact card that takes no focus and pushes nothing: on a phone just
	// above the tab bar, from 1024px at the bottom right over the page gutter. It puts
	// itself away after a few seconds with no countdown drawn (hover, focus or a press holds it),
	// and goes on the close button, on any navigation (the owner decides), when the clock ends or as
	// soon as somebody scrolls or presses something else. It asks for its place only after a quiet
	// moment, and only when the card would lie over nothing anybody could press (moment-spot.ts); then
	// it draws when the overlay queue says a moment may show: while a toast, a tour or an invitation
	// has the screen it waits, and the clock starts only once it is on screen.
	import { onMount, type Snippet } from 'svelte';
	import Icon from '../Icon.svelte';
	import { pressBoxes, QUIET_MS, SEEN_MS, spotFree } from '#lib/moment-spot.js';
	import { overlays } from '#lib/overlays.svelte.js';

	let {
		wanted,
		ms = 7000,
		mark,
		children,
		ondone
	}: {
		/** The owner has something to say (false: nothing is drawn or claimed). */
		wanted: boolean;
		ms?: number;
		mark: Snippet;
		children: Snippet;
		/** It is over. `seen` is false when it went before anybody could have read it. */
		ondone: (seen: boolean) => void;
	} = $props();

	let paused = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;
	const shown = $derived(wanted && overlays.visible === 'moment');

	// The place it would take, drawn empty and unseen so it can be measured before anything shows.
	let ghost = $state<HTMLElement>();
	let card = $state<HTMLElement>();
	/** Quiet, and nothing under it: only then does it join the queue. */
	let clear = $state(false);
	$effect(() => {
		if (!wanted || clear) return;
		let t: ReturnType<typeof setTimeout> | undefined;
		const look = () => {
			if (ghost && spotFree(ghost.getBoundingClientRect(), pressBoxes())) clear = true;
		};
		// Every press, key and scroll starts the quiet again, and so the next look.
		const again = () => {
			clearTimeout(t);
			t = setTimeout(look, QUIET_MS);
		};
		again();
		const on = ['pointerdown', 'keydown', 'wheel', 'touchmove', 'scroll'];
		for (const e of on) addEventListener(e, again, { passive: true, capture: true });
		return () => {
			clearTimeout(t);
			for (const e of on) removeEventListener(e, again, { capture: true });
		};
	});
	$effect(() => {
		if (wanted && clear) return overlays.claim('moment');
	});
	// On screen: a scroll, or a press anywhere else, means they are on their way, so it goes too.
	$effect(() => {
		if (!shown) return;
		const since = performance.now();
		const leave = (e: Event) => {
			if (e.target instanceof Node && card?.contains(e.target)) return;
			ondone(performance.now() - since >= SEEN_MS);
		};
		const on = ['pointerdown', 'wheel', 'touchmove', 'scroll'];
		for (const e of on) addEventListener(e, leave, { passive: true, capture: true });
		return () => {
			for (const e of on) removeEventListener(e, leave, { capture: true });
		};
	});

	// A press ends: the clock starts again in full, so a tap on the card never loses it at once.
	function release() {
		paused = false;
		if (shown) arm();
	}

	function arm() {
		clearTimeout(timer);
		timer = setTimeout(() => (paused ? arm() : ondone(true)), ms);
	}
	$effect(() => {
		if (!shown) return;
		arm();
		return () => clearTimeout(timer);
	});
	onMount(() => () => clearTimeout(timer));
</script>

{#if wanted && !clear}<div class="moment ghost" aria-hidden="true" bind:this={ghost}></div>{/if}
{#if shown}
	<aside
		class="moment"
		bind:this={card}
		data-tour-blocker
		data-moment
		role="status"
		aria-live="polite"
		onmouseenter={() => (paused = true)}
		onmouseleave={() => (paused = false)}
		onfocusin={() => (paused = true)}
		onfocusout={() => (paused = false)}
		onpointerdown={() => (paused = true)}
		onpointerup={release}
		onpointercancel={release}
	>
		<div class="mark">{@render mark()}</div>
		<div class="words">{@render children()}</div>
		<button class="x" type="button" aria-label="Dismiss" onclick={() => ondone(true)}>
			<Icon name="close" size={18} />
		</button>
	</aside>
{/if}

<style>
	.moment {
		position: fixed;
		z-index: var(--z-dock);
		bottom: var(--moment-bottom);
		right: var(--s-3);
		left: var(--s-3);
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--s-3);
		max-width: 24rem;
		margin-left: auto;
		padding: var(--s-2) var(--s-1) var(--s-2) var(--s-3);
		overflow: hidden;
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--e-3);
		color: var(--ink);
		animation: m-slide var(--dur-2) var(--ease-out) both;
	}
	@media (min-width: 1024px) {
		.moment {
			right: calc(var(--frame) + var(--gutter));
			left: auto;
			width: 22rem;
		}
	}
	/* As tall as the longest card, so what is measured is never less than what is drawn. */
	.ghost {
		min-height: 8rem;
		visibility: hidden;
		pointer-events: none;
		animation: none;
	}
	.mark {
		display: grid;
		place-items: center;
	}
	.words {
		display: flex;
		flex-direction: column;
		gap: 1px;
		min-width: 0;
	}
	.words :global(p) {
		margin: 0;
	}
	.x {
		display: grid;
		place-items: center;
		width: var(--tap);
		height: var(--tap);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink2);
		cursor: pointer;
	}
	.x:hover {
		background: var(--sf2);
	}
	.x:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 1px;
	}
	@keyframes m-slide {
		from {
			opacity: 0;
			transform: translateY(10px);
		}
	}
	@keyframes m-fade {
		from {
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.moment {
			animation: m-fade var(--dur-swap) linear both;
		}
	}
</style>
