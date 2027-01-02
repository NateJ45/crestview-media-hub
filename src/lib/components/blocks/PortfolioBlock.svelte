<script lang="ts">
	// "Selected work" on the Creative page (public lift step 10, 2026-12-12): the team's own
	// photographs on an uneven two-column grid (on a phone the wide ones take the whole width and two
	// narrow ones in a row stand side by side), with room around each and a
	// small figure number and a plain caption (what and when, never who). Choosing one opens it
	// large in the picture dialog with Previous and Next. Patterns from Details: an uneven grid
	// with captions (Oliver Bernotat), numbered figures and blank space (M. Fisher), a dense grid
	// on column guides (Internalities), a list over photographs ('kin). Every picture is a real
	// `img` in the server render and nothing waits on a script. A picture that is not public ready
	// is left out, never a broken frame; with fewer than four the hub's approved photos fill in.
	// DESIGN.md "Portfolio page".
	import { page } from '$app/state';
	import { resolveWork } from '#lib/blocks/portfolio.js';
	import type { PortfolioBlock } from '#lib/blocks/types.js';
	import { photos, photoSrc, photoSrcset } from '#lib/content/photos.js';
	import InlineText from './InlineText.svelte';
	import PictureDialog from './parts/PictureDialog.svelte';

	let { block }: { block: PortfolioBlock } = $props();
	const headId = $derived(`${block.id}-h`);
	const work = $derived(resolveWork(block.items, page.data.libraryPhotos, Object.values(photos)));
	let dlg = $state<ReturnType<typeof PictureDialog>>();
</script>

{#if work.length}
	<section class="pf" id={block.id} aria-labelledby={headId}>
		<div class="top">
			{#if block.eyebrow}<p class="eyebrow">{block.eyebrow}</p>{/if}
			<h2 class="pub-display-2" id={headId}>{block.title}</h2>
			{#if block.lede}<p class="lede"><InlineText text={block.lede} /></p>{/if}
		</div>

		<ol class="grid" aria-label="{block.title}, pictures">
			{#each work as w (w.photo.stem)}
				<li
					class="cell"
					data-cell={w.cell}
					data-shape={w.shape}
					data-rest={w.rest}
					data-phone={w.phone}
				>
					<figure>
						<button
							type="button"
							class="frame"
							aria-label="Open larger: {w.caption}"
							onclick={(e) => dlg?.open(w.index, e.currentTarget)}
						>
							<img
								src={photoSrc(w.photo, 1200)}
								srcset={photoSrcset(w.photo)}
								sizes={w.cell === 'big'
									? '(min-width: 1024px) 56vw, (min-width: 640px) 58vw, 100vw'
									: `(min-width: 1024px) 40vw, (min-width: 640px) 42vw, ${w.phone === 'half' ? 46 : 100}vw`}
								alt={w.photo.alt}
								width={w.photo.width}
								height={w.photo.height}
								loading={w.index < 2 ? 'eager' : 'lazy'}
								decoding="async"
								style:object-position={w.photo.position}
							/>
						</button>
						<figcaption>
							<span class="fig">{w.figure}</span>
							<span class="what">{w.caption}</span>
							{#if w.when}<span class="when">{w.when}</span>{/if}
						</figcaption>
					</figure>
				</li>
			{/each}
		</ol>
	</section>

	<PictureDialog
		bind:this={dlg}
		label={block.title}
		list={work.map((w) => ({ photo: w.photo, caption: w.caption, when: w.when }))}
	/>
{/if}

<style>
	.pf {
		padding-block: var(--pub-section);
		scroll-margin-top: var(--pub-anchor);
		display: grid;
		gap: var(--pub-stack-3);
		color: var(--pub-ink);
		min-width: 0;
	}
	.top {
		display: grid;
		gap: var(--pub-stack-1);
		max-width: 48rem;
		min-width: 0;
	}
	.top h2 {
		margin: 0;
		overflow-wrap: break-word;
	}
	.eyebrow {
		margin: 0;
		color: var(--pub-quiet);
	}
	.lede {
		margin: 0;
		font-size: var(--pub-lede);
		line-height: var(--lh-body);
		color: var(--ink2);
	}
	.grid {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--pub-stack-2) var(--pub-grid-gap);
		min-width: 0;
	}
	.cell {
		grid-column: 1 / -1;
		min-width: 0;
	}
	.cell[data-phone='half'] {
		grid-column: span 1;
	}
	figure {
		margin: 0;
		display: grid;
		gap: var(--s-3);
	}
	.frame {
		display: block;
		width: 100%;
		padding: 0;
		border: 0;
		border-radius: var(--r-md);
		overflow: hidden;
		background: var(--ph);
		color: inherit;
		cursor: zoom-in;
		aspect-ratio: 4 / 3;
	}
	[data-shape='portrait'] .frame {
		aspect-ratio: 4 / 5;
	}
	.frame img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.frame:focus-visible {
		outline: 3px solid var(--pub-accent);
		outline-offset: 3px;
	}
	figcaption {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		column-gap: var(--s-3);
		align-items: baseline;
		max-width: 34rem;
		font-size: var(--t-sm);
		line-height: var(--lh-body);
	}
	.fig {
		color: var(--pub-quiet);
		font-variant-numeric: tabular-nums;
		letter-spacing: var(--track-head);
	}
	.what {
		color: var(--ink);
	}
	.when {
		grid-column: 2;
		color: var(--pub-quiet);
	}
	/* Half the width: the number goes on a line of its own, so the words keep the column. */
	@media (max-width: 639.98px) {
		/* A narrow picture with no neighbor has the whole width, so it takes the wide frame too. */
		.cell[data-phone='wide'] .frame {
			aspect-ratio: 4 / 3;
		}
		[data-phone='half'] figcaption {
			grid-template-columns: minmax(0, 1fr);
		}
		[data-phone='half'] .when {
			grid-column: 1;
		}
	}

	@media (min-width: 640px) {
		.grid {
			grid-template-columns: repeat(12, minmax(0, 1fr));
			row-gap: var(--pub-stack-3);
		}
		.cell[data-cell='big'] {
			grid-column: span 7;
		}
		.cell[data-cell='small'] {
			grid-column: span 5;
		}
		/* Every cell fills its row, so the gaps between rows are one even size; the picture and its
		   caption rest at the top or the bottom of that cell, which is where the blank space falls. */
		.cell figure {
			height: 100%;
			align-content: start;
		}
		.cell[data-rest='end'][data-cell='small'] figure {
			align-content: end;
		}
	}
	@media (hover: hover) and (prefers-reduced-motion: no-preference) {
		.frame img {
			transition: transform var(--dur-3) var(--ease-out);
		}
		.frame:hover img {
			transform: scale(1.02);
		}
	}
</style>
