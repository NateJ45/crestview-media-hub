<script lang="ts">
	// A photo beside a heading, a paragraph and a few links (home: the people).
	import { page } from '$app/state';
	import { resolvePhoto } from '#lib/blocks/photos.js';
	import type { PhotoBlock } from '#lib/blocks/types.js';
	import PhotoPlaceholder from '#lib/components/PhotoPlaceholder.svelte';
	import { ListRow } from '#lib/components/ui/index.js';
	import { reveal } from '#lib/motion.js';

	let { block }: { block: PhotoBlock } = $props();
	const headId = $derived(`${block.id}-h`);
</script>

<section class="story {block.span ?? ''}" aria-labelledby={headId} use:reveal>
	<div class="story-photo">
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
		gap: var(--s-4);
		align-content: center;
		padding: var(--s-6) var(--s-5);
	}
	.story-h {
		font-family: var(--serif);
		font-weight: 600;
		font-size: var(--t-2xl);
		line-height: 1.15;
		text-wrap: balance;
	}
	.story-text {
		font-size: var(--t-md);
		line-height: 1.5;
		color: var(--ink2);
	}
	.story-rows {
		border-top: 1px solid var(--ln);
		border-bottom: 1px solid var(--ln);
	}

	@media (min-width: 1024px) {
		.story {
			grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
		}
		.story-photo {
			aspect-ratio: auto;
			min-height: 100%;
		}
		.story-body {
			padding: var(--s-10) var(--s-8);
		}
	}
</style>
