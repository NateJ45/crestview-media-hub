<script lang="ts">
	// A photo beside a heading, a paragraph and a few links (home: the people).
	import { page } from '$app/state';
	import { resolvePhoto } from '#lib/blocks/photos.js';
	import type { PhotoBlock } from '#lib/blocks/types.js';
	import PhotoPlaceholder from '#lib/components/PhotoPlaceholder.svelte';
	import ListRow from '#lib/components/ui/ListRow.svelte';
	import { clipReveal } from '#lib/components/public/page-motion.js';
	import { reveal } from '#lib/motion.js';

	let { block }: { block: PhotoBlock } = $props();
	const headId = $derived(`${block.id}-h`);
</script>

<section
	class="story {block.span ?? ''}"
	class:big={!block.span}
	id={block.id}
	aria-labelledby={headId}
	use:reveal={{ index: 0 }}
>
	<div class="story-photo" use:clipReveal={{ skip: !!block.span }}>
		<PhotoPlaceholder
			photo={resolvePhoto(block.photo, page.data.libraryPhotos)}
			sizes="(min-width: 1280px) 25vw, (min-width: 1024px) 40vw, 100vw"
		/>
	</div>
	<div class="story-body">
		<h2 id={headId} class="story-h">{block.title}</h2>
		<p class="story-text">{block.text}</p>
		{#if block.rows.length}
			<ul class="ui-list story-rows">
				{#each block.rows as row (row.href)}
					<ListRow title={row.title} meta={row.meta} href={row.href} />
				{/each}
			</ul>
		{/if}
	</div>
</section>

<style>
	/* ---------- Story ---------- */
	.story {
		display: grid;
		gap: 0;
		border-radius: var(--r-lg);
		overflow: hidden;
		background: var(--sf);
		box-shadow: var(--e-1);
	}
	.story-photo {
		aspect-ratio: 3 / 2;
	}
	.story-photo :global(.photo),
	.story-photo :global(.ph) {
		border-radius: 0;
	}
	.story-body {
		display: grid;
		gap: var(--pub-stack-1);
		align-content: center;
		padding: var(--pub-card-pad);
	}
	.story-h {
		font-family: var(--sans);
		font-weight: var(--w-bold);
		font-size: var(--t-2xl);
		line-height: var(--lh-tight);
		text-wrap: balance;
	}
	.story-text {
		font-size: var(--t-md);
		line-height: var(--lh-body);
		color: var(--ink2);
	}
	.story-rows {
		border-top: 1px solid var(--ln);
		border-bottom: 1px solid var(--ln);
	}

	/* Inner pages (no span): a big picture opening from the bottom, words with room, no card. */
	.big {
		gap: var(--s-6);
		background: transparent;
		box-shadow: none;
		overflow: visible;
	}
	.big .story-photo {
		aspect-ratio: 4 / 3;
		overflow: hidden;
		border-radius: var(--r-xl);
	}
	.big .story-body {
		padding: 0;
		gap: var(--s-5);
	}
	.big .story-h {
		font-size: var(--pub-display-2);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-tight);
		overflow-wrap: break-word;
	}
	.big .story-text {
		font-size: var(--pub-lede);
		line-height: var(--lh-body);
	}

	@media (min-width: 1024px) {
		.big {
			grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
			gap: var(--pub-stack-3);
			align-items: center;
		}
		.big .story-photo {
			aspect-ratio: 4 / 5;
			min-height: 0;
		}
		.big .story-body {
			padding: 0;
		}
	}
	@media (min-width: 1024px) {
		.story:not(.big) {
			grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
		}
		.story-photo {
			aspect-ratio: auto;
			min-height: 100%;
		}
		.story-body {
			padding: var(--pub-card-pad);
		}
	}
</style>
