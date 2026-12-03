<script lang="ts">
	// The calm "All done" badge beside a checklist's meter (DESIGN.md "Finishing a checklist").
	// It sits in the page, never over it (so it is not an overlay and waits on nothing), and stays
	// while every step is ticked. It goes inside the page's polite live line (the save status),
	// which says it aloud, so it carries no role of its own. `settle`: the last step was just
	// ticked, so it settles in once (a small drop and spring); a page that opens already finished
	// shows it still. Colour (state green) is beside the word and the tick. Reduced motion: it
	// simply appears.
	import Icon from '../Icon.svelte';

	let { settle = false }: { settle?: boolean } = $props();
</script>

<span class="ready" class:settle>
	<Icon name="check" size={18} stroke={2.8} />All done
</span>

<style>
	.ready {
		margin: 0 0 0 auto;
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		padding: var(--s-h) var(--s-3) var(--s-h) var(--s-2);
		border-radius: var(--r-pill);
		background: var(--okbg);
		color: var(--ok);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		line-height: var(--lh-body);
		box-shadow: inset 0 0 0 2px var(--ok); /* raw-ok: ring in the per-instance colour; no ring token takes a variable colour */
		white-space: nowrap;
	}
	.settle {
		/* After the ticks' ripple has started, so the eye goes down the list, then here. */
		animation: settle var(--dur-3) var(--ease-spring) var(--dur-swap) both;
	}
	@keyframes settle {
		from {
			opacity: 0;
			transform: translateY(-6px) scale(0.92);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.settle {
			animation: none;
		}
	}
</style>
