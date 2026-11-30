<script lang="ts">
	// The closing band: the page's last big thing is the invitation. A dark full-bleed band with
	// the heading and one reassuring line, and the form as two numbered steps (TryForm layout
	// "closing"). It bleeds from inside this component (a pseudo-element wider than the page
	// frame, clipped by the shell's overflow-x), so PageBlocks needs no change.
	import type { TryFormBlock } from '#lib/blocks/types.js';
	import TryForm from '#lib/components/public/TryForm.svelte';
	import { lineReveal } from '#lib/components/public/page-motion.js';

	let { block }: { block: TryFormBlock } = $props();
	const headId = $derived(`${block.id}-h`);
</script>

<section class="band pub-closing-band" id={block.id} aria-labelledby={headId}>
	<div class="in">
		<div class="words">
			<h2 id={headId} class="pub-display-1" use:lineReveal>{block.title}</h2>
			<p class="lede">{block.lede}</p>
		</div>
		<div class="form">
			<TryForm layout="closing" idPrefix="{block.id}-try" />
		</div>
	</div>
</section>

<style>
	.band {
		position: relative;
		isolation: isolate;
		display: flex;
		align-items: center;
		min-height: 100svh;
		padding-block: var(--pub-section) calc(var(--pub-section) / 2 + var(--dock-clear));
		scroll-margin-top: var(--sticky-top);
		color: var(--pub-on-stage);
	}
	/* Last in the page frame: pull the band over the frame's bottom padding so no light strip
	   shows above the footer (Closing.svelte drops its top margin to match). */
	.band:last-child {
		margin-bottom: calc(-1 * var(--wrap-pb, var(--s-12)));
	}
	:global(.page-wrap[data-rhythm='inner']) .band:last-child {
		--wrap-pb: clamp(var(--s-12), 8vw, 7rem);
	}
	.band::before {
		content: '';
		position: absolute;
		z-index: -1;
		inset: 0 calc(50% - 50vw);
		background: var(--pub-stage);
	}
	.in {
		display: grid;
		gap: var(--s-8);
		width: 100%;
		min-width: 0;
	}
	.words {
		display: grid;
		gap: var(--s-4);
		align-content: start;
		min-width: 0;
	}
	h2 {
		color: var(--pub-on-stage);
		overflow-wrap: break-word;
	}
	.lede {
		max-width: 32rem;
		font-size: var(--pub-lede);
		line-height: 1.4;
		color: var(--pub-quiet-on-stage);
	}
	.form {
		min-width: 0;
	}
	@media (min-width: 1024px) {
		.band {
			min-height: 90vh;
		}
		.in {
			grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
			gap: var(--s-12);
			align-items: start;
		}
	}
</style>
