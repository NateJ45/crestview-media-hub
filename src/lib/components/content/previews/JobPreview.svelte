<script lang="ts">
	// One job as the public site draws it, from the draft words laid over the job's code data:
	// the real grid card (what it is, time, button) and the real jobs-page section (what it is,
	// time, a Sunday, what you need to know, button). Why and what you learn show only on the
	// story style of the home page, which needs the whole page, so they are not drawn here.
	import type { JobCardsBlock } from '#lib/blocks/types.js';
	import JobCardsGrid from '#lib/components/blocks/parts/JobCardsGrid.svelte';
	import JobCardsTabs from '#lib/components/blocks/parts/JobCardsTabs.svelte';
	import { jobItems } from '#lib/content/pages/shared.js';
	import type { JobKey } from '#lib/content/hub.js';
	import type { JobWording } from '#lib/job-wording.js';

	let { jobKey, words }: { jobKey: JobKey; words: JobWording } = $props();

	const base = $derived(jobItems(['av', 'creative']).find((j) => j.key === jobKey));
	const item = $derived(base ? { ...base, ...words } : null);
	const block = (variant: 'cards' | 'tabs'): JobCardsBlock | null =>
		item
			? {
					id: `preview-${variant}`,
					type: 'jobCards',
					variant,
					title: '',
					lede: '',
					link: null,
					timeNote: '',
					jobs: [item]
				}
			: null;
	const card = $derived(block('cards'));
	const jobPage = $derived(block('tabs'));
</script>

{#if card && jobPage}
	<div class="jp">
		<section class="part" aria-label="On the card">
			<h3>On the card</h3>
			<div class="card"><JobCardsGrid block={card} /></div>
		</section>
		<section class="part" aria-label="On the job page">
			<h3>On the job page</h3>
			<div class="page"><JobCardsTabs block={jobPage} /></div>
		</section>
	</div>
{/if}

<style>
	.jp {
		display: grid;
		gap: var(--s-6);
	}
	.part {
		display: grid;
		gap: var(--s-3);
	}
	h3 {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	.card :global(.sh) {
		display: none;
	}
	/* The words are what is being edited: the picture shrinks to a banner so they stay in view. */
	.card :global(.media) {
		aspect-ratio: 16 / 9;
		view-transition-name: none !important;
	}
	/* The jobs-page section is built for a whole window: here it is one narrow column of words,
	   without the jump bar, the picture and the guides under it. */
	.page.page :global(.jump),
	.page.page :global(.learn),
	.page.page :global(.media),
	.page.page :global(.num),
	.page.page :global(.bar) {
		display: none;
	}
	.page.page :global(.job) {
		grid-template-columns: minmax(0, 1fr);
		gap: var(--s-4);
	}
	.page.page :global(.name) {
		font-size: var(--t-xl);
		line-height: var(--lh-tight);
	}
	.page.page :global(.text) {
		font-size: var(--t-md);
	}
</style>
