<script lang="ts">
	// The closing panel: the page's last big thing is the invitation. One wide rounded navy panel
	// inset from the page edges, with the heading and one reassuring line, and the form as two
	// numbered steps (TryForm layout "closing"). The section keeps the `pub-closing-band` marker
	// (the Dock hides while a field inside has focus); the panel settles as it comes into view.
	import { page } from '$app/state';
	import type { LiveData, TryFormBlock } from '#lib/blocks/types.js';
	import TryForm from '#lib/components/public/TryForm.svelte';
	import { lineReveal } from '#lib/components/public/page-motion.js';
	import { panelSettle } from '#lib/components/public/panel-settle.js';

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
	<div class="panel" use:panelSettle>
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
	</div>
</section>

<style>
	.band {
		margin-top: clamp(var(--s-8), 6vw, var(--s-16));
		padding-inline: var(--gutter);
		padding-bottom: var(--gutter);
		scroll-margin-top: var(--sticky-top);
	}
	/* /try: the panel is the page, so it starts under the corner controls (they sit over it). */
	.band:first-child {
		margin-top: 0;
		padding-top: var(--gutter);
	}
	.panel {
		display: flex;
		align-items: center;
		min-height: calc(100svh - 2 * var(--gutter));
		padding-block: var(--pub-section) calc(var(--pub-section) / 2 + var(--dock-clear));
		border-radius: 24px;
		background: var(--pub-stage);
		color: var(--pub-on-stage);
		transition: background-color var(--dur-2) var(--press);
	}
	.band:first-child .panel {
		padding-top: max(var(--pub-section), calc(var(--topline-h) + var(--s-8)));
	}
	/* A touch lighter while a pointer is over it or a field inside has focus. */
	@media (hover: hover) {
		.panel:hover {
			background: color-mix(in srgb, var(--pub-stage) 93%, var(--pub-on-stage));
		}
	}
	.panel:focus-within {
		background: color-mix(in srgb, var(--pub-stage) 93%, var(--pub-on-stage));
	}
	.in {
		display: grid;
		gap: var(--s-8);
		width: 100%;
		max-width: var(--public-max);
		margin-inline: auto;
		padding-inline: max(var(--s-5), var(--public-pad));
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
	@media (min-width: 640px) {
		.panel {
			border-radius: 36px;
		}
	}
	@media (min-width: 1024px) {
		.panel {
			min-height: 90vh;
		}
		.in {
			grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
			gap: var(--s-12);
			align-items: start;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.panel {
			transition: none;
		}
	}
</style>
