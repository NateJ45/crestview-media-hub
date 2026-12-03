<script lang="ts">
	// "You would be in good company": what volunteers say, in the serif, with a job and how long
	// (never a name). With a picture: photo left (3:2), quotes right; without: the quotes alone
	// on a tint band in up to two columns. No items = no section at all. Nothing moves.
	import { page } from '$app/state';
	import { resolvePhoto } from '#lib/blocks/photos.js';
	import type { VoicesBlock } from '#lib/blocks/types.js';
	import { photoSrc, photoSrcset } from '#lib/content/photos.js';

	let { block }: { block: VoicesBlock } = $props();
	const headId = $derived(`${block.id}-h`);
	const items = $derived(block.items.filter((v) => v.quote.trim()).slice(0, 4));
	const photo = $derived(resolvePhoto(block.photo, page.data.libraryPhotos));
</script>

{#if items.length}
	<section class="voices" class:tint={!photo} id={block.id} aria-labelledby={headId}>
		<h2 id={headId} class="pub-display-2">{block.title}</h2>
		<div class="body" class:with-photo={!!photo}>
			{#if photo}
				<img
					src={photoSrc(photo, 1200)}
					srcset={photoSrcset(photo)}
					sizes="(min-width: 1024px) 55vw, 100vw"
					alt={photo.alt}
					width={photo.width}
					height={photo.height}
					loading="lazy"
					decoding="async"
					style:object-position={photo.position}
				/>
			{/if}
			<div class="quotes" class:two={!photo && items.length > 1}>
				{#each items as v, i (i)}
					<figure>
						<blockquote><p>&ldquo;{v.quote}&rdquo;</p></blockquote>
						{#if v.role}<figcaption>{v.role}</figcaption>{/if}
					</figure>
				{/each}
			</div>
		</div>
	</section>
{/if}

<style>
	.voices {
		position: relative;
		isolation: isolate;
		display: grid;
		gap: var(--pub-stack-2);
		padding-block: var(--pub-section);
		scroll-margin-top: var(--pub-anchor);
		min-width: 0;
	}
	/* No picture: a full-width tint band behind the quotes. */
	.tint::before {
		content: '';
		position: absolute;
		z-index: -1;
		inset: 0 calc(50% - 50vw);
		background: var(--pub-tint);
	}
	h2 {
		color: var(--pub-ink);
		overflow-wrap: break-word;
	}
	.body {
		display: grid;
		gap: var(--pub-stack-2);
		min-width: 0;
	}
	img {
		display: block;
		width: 100%;
		aspect-ratio: 4 / 3;
		object-fit: cover;
		border-radius: var(--r-xl);
	}
	.quotes {
		display: grid;
		gap: var(--pub-stack-3);
		align-content: center;
		min-width: 0;
	}
	figure {
		margin: 0;
		display: grid;
		gap: var(--s-3);
		min-width: 0;
	}
	blockquote {
		margin: 0;
	}
	p {
		margin: 0;
		font-family: var(--serif);
		font-size: var(--t-lg);
		line-height: var(--lh-snug);
		color: var(--pub-ink);
		text-wrap: pretty;
		overflow-wrap: break-word;
	}
	figcaption {
		font-size: var(--t-sm);
		color: var(--pub-quiet);
	}
	@media (min-width: 1024px) {
		p {
			font-size: var(--t-xl);
		}
		.with-photo {
			grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
			gap: var(--pub-stack-3);
			align-items: center;
		}
		.with-photo img {
			aspect-ratio: 3 / 2;
		}
		.quotes.two {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: var(--pub-stack-3);
		}
	}
</style>
