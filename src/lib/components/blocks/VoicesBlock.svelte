<script lang="ts">
	// What volunteers say, one oversized quote at a time: the quote in the serif (quotations are the
	// one place public pages use it), the credit small under it exactly as a leader typed it, then
	// "2 of 5" with Previous and Next. Every quote is in the server render as a list; with scripts
	// (html.js, set before first paint) the list becomes one stage whose height is the tallest
	// quote, so nothing under it moves when a short one follows a long one. Arrow keys work while
	// focus is in the section, a sideways swipe on the quote does the same as the buttons, and it
	// never advances by itself. One quote: no counter, no buttons. No quotes: no section at all.
	// Patterns from Sundae Creative (the rule beside an oversized quote), Frontify (controls in the
	// left column) and Casa Momo (a quiet count); DESIGN.md "Voices block".
	import { page } from '$app/state';
	import { resolvePhoto } from '#lib/blocks/photos.js';
	import type { VoicesBlock } from '#lib/blocks/types.js';
	import { QUOTE_LONG, stepVoice, voiceItems } from '#lib/blocks/voices.js';
	import Icon from '#lib/components/Icon.svelte';
	import { photoSrc, photoSrcset } from '#lib/content/photos.js';

	// `joined`: the band above is the same tint (the gallery of moments on /av), so this one adds
	// no space of its own at the top: one gap, never two paddings added up.
	let { block, joined = false }: { block: VoicesBlock; joined?: boolean } = $props();
	const headId = $derived(`${block.id}-h`);
	const items = $derived(voiceItems(block.items));
	const photo = $derived(resolvePhoto(block.photo, page.data.libraryPhotos));
	const many = $derived(items.length > 1);
	let at = $state(0);
	const cur = $derived(Math.min(at, Math.max(0, items.length - 1)));
	// Read out after a move only, so the first quote is not announced twice on load.
	let said = $state('');

	function go(by: number) {
		if (!many) return;
		at = stepVoice(cur, by, items.length);
		const v = items[at];
		said = `${at + 1} of ${items.length}. ${v.quote} ${v.role}`.trim();
	}

	/** Arrow keys anywhere in the section, and a sideways swipe on the quote (touch and pen). */
	function moves(node: HTMLElement) {
		let id = -1;
		let x0 = 0;
		let y0 = 0;
		const key = (e: KeyboardEvent) => {
			if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
			if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
			if (!many) return;
			e.preventDefault();
			go(e.key === 'ArrowLeft' ? -1 : 1);
		};
		const down = (e: PointerEvent) => {
			if (e.pointerType === 'mouse' || !(e.target as Element).closest?.('[data-stage]')) return;
			id = e.pointerId;
			x0 = e.clientX;
			y0 = e.clientY;
		};
		const up = (e: PointerEvent) => {
			if (e.pointerId !== id) return;
			id = -1;
			const dx = e.clientX - x0;
			const dy = e.clientY - y0;
			if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
		};
		const cancel = () => (id = -1);
		node.addEventListener('keydown', key);
		node.addEventListener('pointerdown', down);
		node.addEventListener('pointerup', up);
		node.addEventListener('pointercancel', cancel);
		return {
			destroy() {
				node.removeEventListener('keydown', key);
				node.removeEventListener('pointerdown', down);
				node.removeEventListener('pointerup', up);
				node.removeEventListener('pointercancel', cancel);
			}
		};
	}
</script>

{#if items.length}
	<section
		class="voices"
		class:many
		class:with-photo={!!photo}
		class:joined
		id={block.id}
		aria-labelledby={headId}
		use:moves
	>
		<h2 id={headId} class="title">{block.title}</h2>
		{#if photo}
			<img
				class="photo"
				src={photoSrc(photo, 1200)}
				srcset={photoSrcset(photo)}
				sizes="(min-width: 1024px) 40vw, 100vw"
				alt={photo.alt}
				width={photo.width}
				height={photo.height}
				loading="lazy"
				decoding="async"
				style:object-position={photo.position}
			/>
		{/if}
		<ul class="stage" role="list" data-stage>
			{#each items as v, i (i)}
				<li class:on={i === cur}>
					<figure>
						<blockquote class:long={v.quote.length >= QUOTE_LONG}>
							<p>&ldquo;{v.quote}&rdquo;</p>
						</blockquote>
						{#if v.role}<figcaption>{v.role}</figcaption>{/if}
					</figure>
				</li>
			{/each}
		</ul>
		{#if many}
			<div class="foot">
				<p class="count">{cur + 1} of {items.length}</p>
				<div class="btns">
					<button type="button" class="btn" aria-label="Previous quote" onclick={() => go(-1)}>
						<Icon name="arrow-left" size={20} stroke={2.2} />
					</button>
					<button type="button" class="btn" aria-label="Next quote" onclick={() => go(1)}>
						<Icon name="arrow-right" size={20} stroke={2.2} />
					</button>
				</div>
				<p class="sr" aria-live="polite">{said}</p>
			</div>
		{/if}
	</section>
{/if}

<style>
	/* Its own full-width tint band and its own space (PageBlocks gives it a flush frame). */
	.voices {
		position: relative;
		isolation: isolate;
		display: grid;
		grid-template-areas: 'title' 'stage' 'foot';
		gap: var(--pub-stack-1);
		padding-block: var(--pub-section);
		scroll-margin-top: var(--pub-anchor);
		min-width: 0;
		color: var(--pub-ink);
	}
	.voices.with-photo {
		grid-template-areas: 'title' 'photo' 'stage' 'foot';
	}
	.voices.joined {
		padding-top: 0;
	}
	.voices::before {
		content: '';
		position: absolute;
		z-index: -1;
		inset: 0 calc(50% - 50vw);
		background: var(--pub-tint);
	}
	/* The quote leads, so the heading is a quiet label, not display type. */
	.title {
		grid-area: title;
		margin: 0;
		font-size: var(--t-md);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
		overflow-wrap: break-word;
	}
	.photo {
		grid-area: photo;
		display: block;
		width: 100%;
		height: auto;
		aspect-ratio: 16 / 9;
		object-fit: cover;
		border-radius: var(--r-xl);
		margin-bottom: var(--pub-stack-1);
	}
	/* Without scripts: every quote, one under another, beside one rule. */
	.stage {
		grid-area: stage;
		display: grid;
		gap: var(--pub-stack-2);
		list-style: none;
		margin: 0;
		/* Room for the hung opening mark between the rule and the words. */
		padding: 0 0 0 calc(var(--pub-stack-1) + var(--s-2));
		border-left: 1px solid var(--pub-rule);
		min-width: 0;
		touch-action: pan-y;
	}
	li {
		min-width: 0;
	}
	figure {
		display: grid;
		gap: var(--pub-stack-1);
		margin: 0;
		min-width: 0;
	}
	blockquote {
		margin: 0;
	}
	p {
		margin: 0;
	}
	blockquote p {
		font-family: var(--serif);
		font-size: var(--pub-statement);
		line-height: var(--lh-head);
		letter-spacing: var(--track-head);
		/* The opening mark hangs in the margin so the words line up with the credit. */
		text-indent: -0.42em; /* raw-ok: the width of Newsreader's opening quote mark */
		text-wrap: pretty;
		overflow-wrap: break-word;
	}
	blockquote.long p,
	.with-photo blockquote p {
		font-size: calc(var(--pub-statement) * 0.8);
	}
	.with-photo blockquote.long p {
		font-size: calc(var(--pub-statement) * 0.66);
	}
	figcaption {
		font-size: var(--t-md);
		font-weight: var(--w-medium);
		line-height: var(--lh-snug);
		color: var(--pub-quiet);
		overflow-wrap: break-word;
	}

	/* With scripts: the quotes share one cell, so the stage is as tall as the tallest and the
	   counter and buttons never move. The one that leaves fades out fast where it is; the one that
	   arrives fades in with a short rise. */
	:global(html.js) .many .stage {
		gap: 0;
	}
	:global(html.js) .many li {
		grid-area: 1 / 1;
		opacity: 0;
		visibility: hidden;
		transform: translateY(var(--s-3));
		transition:
			opacity var(--dur-1) var(--ease-exit),
			visibility 0s linear var(--dur-1),
			transform 0s linear var(--dur-1);
	}
	:global(html.js) .many li.on {
		opacity: 1;
		visibility: visible;
		transform: none;
		transition:
			opacity var(--dur-3) var(--ease-out),
			transform var(--dur-3) var(--ease-out);
	}
	:global(html.js.calm) .many li {
		transform: none;
		transition:
			opacity var(--dur-1) linear,
			visibility 0s linear var(--dur-1);
	}
	:global(html.js.calm) .many li.on {
		transition: opacity var(--dur-1) linear;
	}

	.foot {
		grid-area: foot;
		display: none;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		padding-top: var(--pub-stack-1);
		border-top: 1px solid var(--pub-rule);
	}
	:global(html.js) .foot {
		display: flex;
	}
	.count {
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
		color: var(--pub-quiet);
		font-variant-numeric: tabular-nums;
	}
	.btns {
		display: flex;
		gap: var(--s-2);
	}
	.btn {
		display: inline-grid;
		place-items: center;
		width: var(--tap);
		height: var(--tap);
		border: 1px solid var(--pub-rule);
		border-radius: var(--r-pill);
		background: var(--sf);
		color: var(--pub-ink);
		cursor: pointer;
		transition:
			transform var(--dur-1) var(--ease-out),
			border-color var(--dur-1) var(--ease-out);
	}
	.btn:hover {
		border-color: var(--pub-ink);
	}
	.btn:active {
		transform: scale(0.96);
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	@media (min-width: 1024px) {
		/* No picture: the label and the controls in a narrow left column, the quote beside them. */
		.voices {
			grid-template-columns: minmax(0, 3fr) minmax(0, 9fr);
			grid-template-rows: auto 1fr;
			grid-template-areas:
				'title stage'
				'foot stage';
			gap: var(--pub-stack-2) var(--pub-stack-3);
		}
		.foot {
			align-self: start;
		}
		.stage {
			padding-left: var(--pub-stack-2);
		}
		/* A picture takes the left column; label, quote and controls stack beside it. */
		.voices.with-photo {
			grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
			grid-template-rows: auto 1fr auto;
			grid-template-areas:
				'photo title'
				'photo stage'
				'photo foot';
		}
		.with-photo .photo {
			height: 100%;
			margin-bottom: 0;
			aspect-ratio: 4 / 5;
		}
		.with-photo .foot {
			align-self: end;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.btn {
			transition: none;
		}
	}
</style>
