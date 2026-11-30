<script lang="ts">
	// The one reserved spot for a moment (a level, a badge, new thanks): docs/DESIGN.md "One
	// overlay at a time". A compact card that takes no focus and pushes nothing: on a phone just
	// above the tab bar, from 1024px at the bottom right over the page gutter. A thin bar runs
	// out as the countdown (hover or focus holds it), and it goes on the close button, on any
	// navigation (the owner decides) or when the clock ends. It draws only when the overlay
	// queue says a moment may show; while a toast, a tour or an invitation has the screen it
	// waits, and the countdown starts only once it is on screen.
	import { onMount, type Snippet } from 'svelte';
	import Icon from '../Icon.svelte';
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
		/** The clock ended or the close button was pressed. */
		ondone: () => void;
	} = $props();

	let paused = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;
	const shown = $derived(wanted && overlays.visible === 'moment');

	$effect(() => {
		if (wanted) return overlays.claim('moment');
	});

	function arm() {
		clearTimeout(timer);
		timer = setTimeout(() => (paused ? arm() : ondone()), ms);
	}
	$effect(() => {
		if (!shown) return;
		arm();
		return () => clearTimeout(timer);
	});
	onMount(() => () => clearTimeout(timer));
</script>

{#if shown}
	<aside
		class="moment"
		data-tour-blocker
		data-moment
		role="status"
		aria-live="polite"
		onmouseenter={() => (paused = true)}
		onmouseleave={() => (paused = false)}
		onfocusin={() => (paused = true)}
		onfocusout={() => (paused = false)}
	>
		<div class="mark">{@render mark()}</div>
		<div class="words">{@render children()}</div>
		<button class="x" type="button" aria-label="Dismiss" onclick={ondone}>
			<Icon name="close" size={18} />
		</button>
		<span class="bar" aria-hidden="true" style:--ms="{ms}ms" class:paused></span>
	</aside>
{/if}

<style>
	.moment {
		position: fixed;
		z-index: 40;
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
		box-shadow:
			0 0 0 1px var(--ln),
			var(--e-3, 0 12px 32px rgb(0 0 0 / 0.28));
		color: var(--ink);
		animation: m-slide 240ms var(--ease-out) both;
	}
	@media (min-width: 1024px) {
		.moment {
			right: calc(var(--frame) + var(--gutter));
			left: auto;
			width: 22rem;
		}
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
	/* The time left: a thin line that runs out; hovering holds it. */
	.bar {
		position: absolute;
		inset: auto 0 0 0;
		height: 3px;
		background: var(--acc);
		transform-origin: left;
		animation: m-run var(--ms) linear both;
	}
	.bar.paused {
		animation-play-state: paused;
	}
	@keyframes m-slide {
		from {
			opacity: 0;
			transform: translateY(10px);
		}
	}
	@keyframes m-run {
		to {
			transform: scaleX(0);
		}
	}
	@keyframes m-fade {
		from {
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.moment {
			animation: m-fade 160ms linear both;
		}
		.bar {
			display: none;
		}
	}
</style>
