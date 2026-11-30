<script lang="ts">
	// The closing band: the page's last big thing is the invitation. A dark full-bleed band with
	// the heading and one reassuring line, and the form as two numbered steps (TryForm layout
	// "closing"). It bleeds from inside this component (a pseudo-element wider than the page
	// frame, clipped by the shell's overflow-x), so PageBlocks needs no change.
	import { page } from '$app/state';
	import type { LiveData, TryFormBlock } from '#lib/blocks/types.js';
	import TryForm from '#lib/components/public/TryForm.svelte';
	import { lineReveal } from '#lib/components/public/page-motion.js';

	type Choice = import('svelte').ComponentProps<typeof TryForm>['job'];

	let {
		block,
		form,
		job
	}: { block: TryFormBlock; form?: LiveData['form']; job?: LiveData['job'] } = $props();
	const headId = $derived(`${block.id}-h`);
	// On /try this is the page, so its heading is the h1.
	const level = $derived(page.url.pathname === '/try' ? 'h1' : 'h2');
</script>

<section class="band pub-closing-band" id={block.id} aria-labelledby={headId}>
	<div class="in">
		<div class="words">
			<svelte:element this={level} id={headId} class="pub-display-1" use:lineReveal>
				{block.title}
			</svelte:element>
			<p class="lede">{block.lede}</p>
		</div>
		<div class="form">
			<TryForm
				layout="closing"
				idPrefix="{block.id}-try"
				values={form?.values}
				errors={form?.errors}
				problem={form?.problem ?? null}
				job={job as Choice}
			/>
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
		padding-block: max(var(--pub-section), calc(var(--topline-h) + var(--s-8)))
			calc(var(--pub-section) / 2 + var(--dock-clear));
		scroll-margin-top: var(--sticky-top);
		color: var(--pub-on-stage);
	}
	/* A bleeding block (PageBlocks draws it outside the page frame, so it keeps its own frame
	   and meets the footer with no light strip: Closing.svelte drops its top margin). */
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
		max-width: var(--public-max);
		margin-inline: auto;
		padding-inline: var(--public-pad);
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
