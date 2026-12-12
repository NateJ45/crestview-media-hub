<script lang="ts">
	// "Why it matters": a few big sentences. With NO photos it is the light layout: plain page
	// colour, one sentence per screen, each word grey (--pub-quiet) turning ink as it crosses about
	// 65% of the screen height. With photos (block.photos has one that resolves) it becomes a dark
	// band where every sentence is followed by its own picture (public lift step 6, 2026-12-12):
	// the picture starts as a rounded card inset from the page edges and grows to full bleed as it
	// scrolls through, then the next sentence, and the closing line last. No pin, no snap, no
	// sticky stage: one rAF-coalesced scroll handler writes a few custom properties (clip-path
	// inset, radius, a small image scale; maths in src/lib/blocks/statement.ts), no GSAP. Every
	// sentence is in the server render at full contrast. Without script, with reduced motion or
	// Save-Data (html.calm) the section is sentence, picture, sentence, picture at rest: every word
	// lit, every picture full width. A slot with no approved photo draws PhotoPlaceholder's panel.
	// Screen readers get each sentence once (visually hidden text, the word spans are aria-hidden);
	// a line holding a link is drawn whole so the link stays real.
	// DESIGN.md "Statement with growing pictures".
	import { onMount } from 'svelte';
	import '../public/round-edge.css';
	import { page } from '$app/state';
	import { parseInline } from '#lib/blocks/inline.js';
	import { resolvePhoto } from '#lib/blocks/photos.js';
	import { growLevel, inkPercent, lineWords, litLevel } from '#lib/blocks/statement.js';
	import type { StatementBlock } from '#lib/blocks/types.js';
	import { photoSrc, photoSrcset } from '#lib/content/photos.js';
	import PhotoPlaceholder from '#lib/components/PhotoPlaceholder.svelte';
	import InlineText from './InlineText.svelte';

	let { block }: { block: StatementBlock } = $props();

	const items = $derived(
		block.lines.map((text, i) => ({
			text,
			parsed: lineWords(parseInline(text)),
			photo: resolvePhoto(block.photos?.[i]?.photo, page.data.libraryPhotos)
		}))
	);
	const headId = $derived(`${block.id}-h`);
	// The picture version needs at least one photo that resolves.
	const staged = $derived(items.some((it) => !!it.photo));

	let root = $state<HTMLElement>();

	onMount(() => {
		if (!root) return;
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		return enhance(root, staged);
	});

	/** Words light as they cross the screen; in the picture layout each picture also grows. */
	function enhance(host: HTMLElement, withPictures: boolean) {
		const rows = [...host.querySelectorAll<HTMLElement>('[data-words]')].map((line) => {
			const els = [...line.querySelectorAll<HTMLElement>('[data-w]')];
			return { els, strong: els.map((e) => e.dataset.w === 'strong'), seen: els.map(() => -1) };
		});
		const pics = withPictures
			? [...host.querySelectorAll<HTMLElement>('[data-pic]')].map((el) => ({ el, seen: -1 }))
			: [];
		let frame = 0;
		function update() {
			frame = 0;
			const H = innerHeight;
			for (const row of rows) {
				row.els.forEach((el, i) => {
					const level = litLevel({
						top: el.getBoundingClientRect().top,
						height: H,
						index: i,
						count: row.els.length,
						strong: row.strong[i]
					});
					if (row.seen[i] !== level) {
						row.seen[i] = level;
						el.style.setProperty('--lit', String(inkPercent(level)));
					}
				});
			}
			for (const pic of pics) {
				const g = growLevel(pic.el.getBoundingClientRect().top, H);
				if (pic.seen !== g) {
					pic.seen = g;
					pic.el.style.setProperty('--g', String(g));
				}
			}
		}
		const schedule = () => {
			if (!frame) frame = requestAnimationFrame(update);
		};
		update();
		addEventListener('scroll', schedule, { passive: true });
		addEventListener('resize', schedule);
		return () => {
			cancelAnimationFrame(frame);
			removeEventListener('scroll', schedule);
			removeEventListener('resize', schedule);
			pics.forEach((p) => p.el.style.removeProperty('--g'));
		};
	}
</script>

{#snippet sentence(item: (typeof items)[number])}
	{#if item.parsed.hasLink}
		<p class="words whole"><InlineText text={item.text} /></p>
	{:else}
		<p class="words" data-words>
			<span class="visually-hidden">{item.parsed.plain}</span>
			<span aria-hidden="true">
				{#each item.parsed.words as word, w (w)}<span
						class="w"
						data-w={word.strong ? 'strong' : 'plain'}
					>
						{#each word.segs as seg, s (s)}{#if seg.strong}<strong>
									{#if seg.em}<em>{seg.text}</em>{:else}{seg.text}{/if}
								</strong>{:else if seg.em}<em>{seg.text}</em>{:else}{seg.text}{/if}{/each}
					</span>{' '}{/each}
			</span>
		</p>
	{/if}
{/snippet}

{#if staged}
	<section class="st staged" data-no-reveal id={block.id} aria-labelledby={headId} bind:this={root}>
		<div class="track edge-top">
			<p class="eyebrow">{block.eyebrow}</p>
			{#each items as item, i (i)}
				<div class="chap">
					<div class="sentence">{@render sentence(item)}</div>
					<div class="pic" data-pic>
						<div class="frame">
							{#if item.photo}
								<img
									src={photoSrc(item.photo)}
									srcset={photoSrcset(item.photo)}
									sizes="100vw"
									alt=""
									width={item.photo.width}
									height={item.photo.height}
									loading={i === 0 ? 'eager' : 'lazy'}
									decoding="async"
									style:object-position={item.photo.position}
								/>
							{:else}
								<PhotoPlaceholder tone="photo" icon="camera" height="100%" />
							{/if}
						</div>
					</div>
				</div>
			{/each}
			<h2 id={headId} class="closing pub-display-2">{block.closing}</h2>
		</div>
	</section>
{:else}
	<section class="st" id={block.id} aria-labelledby={headId} bind:this={root}>
		<p class="eyebrow">{block.eyebrow}</p>
		<div class="col">
			{#each items as item, i (i)}
				<div class="line">{@render sentence(item)}</div>
			{/each}
		</div>
		<h2 id={headId} class="closing pub-display-2">{block.closing}</h2>
	</section>
{/if}

<style>
	.st {
		padding-block: var(--pub-section);
		scroll-margin-top: var(--pub-anchor);
		background: var(--pub-paper);
		color: var(--pub-ink);
		min-width: 0;
	}
	.eyebrow {
		margin: 0 0 var(--s-6);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--pub-accent);
	}
	.col {
		font-family: var(--sans);
		font-size: var(--pub-statement);
		font-weight: var(--w-medium);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-tight);
		min-width: 0;
	}
	.line {
		position: relative;
		margin-bottom: 40vh;
		text-wrap: balance;
		overflow-wrap: break-word;
	}
	.words {
		position: relative;
		margin: 0;
		color: var(--pub-ink);
	}
	.words :global(a) {
		color: var(--pub-accent);
		text-decoration: underline;
	}
	.w {
		color: var(--pub-ink);
	}
	/* Script on and motion allowed: grey until the scroll lights the word (--lit, 0 to 100). */
	:global(html.js:not(.calm)) .st .w {
		color: color-mix(in srgb, var(--pub-ink) calc(var(--lit, 0) * 1%), var(--pub-quiet));
	}
	.closing {
		margin: 0;
		color: var(--pub-ink);
		text-wrap: balance;
	}

	@media (min-width: 1024px) {
		.eyebrow,
		.closing {
			text-align: center;
		}
		.col {
			max-width: 16em;
			margin-inline: auto;
			text-align: center;
		}
		.line {
			margin-bottom: 30vh;
		}
	}

	/* ---- With pictures: dark, full bleed, a sentence then its picture ---- */
	.staged {
		padding: 0;
		background: transparent;
	}
	.staged .track {
		position: relative;
		width: 100vw;
		margin-inline: calc(50% - 50vw);
		padding-block: var(--s-16) var(--s-12);
		background: var(--pub-stage);
		color: var(--pub-on-stage);
		font-family: var(--sans);
	}
	/* The rounded top (round-edge.css) rises over the film's dark foot, which is the same navy as
	   this section, so a light hairline follows the curve to keep the corners visible. */
	:global(html.js:not(.calm)) .staged .track::after {
		content: '';
		position: absolute;
		inset: 0;
		z-index: 3;
		border-radius: inherit;
		box-shadow: inset 0 1px 0 color-mix(in srgb, var(--pub-on-stage) 26%, transparent); /* raw-ok: ring or edge in a per-element colour or width; no ring token takes a colour (reported for wave 2) */
		pointer-events: none;
	}
	.staged .eyebrow {
		margin: 0 0 var(--s-6);
		padding-inline: var(--pub-gutter);
		font-size: var(--t-base);
		font-weight: var(--w-medium);
		letter-spacing: 0;
		text-transform: none;
		color: var(--pub-quiet-on-stage);
	}
	.chap {
		display: grid;
		gap: var(--s-6);
		margin-bottom: var(--s-12);
		min-width: 0;
	}
	.sentence {
		max-width: 20em;
		padding-inline: var(--pub-gutter);
		font-size: var(--pub-statement);
		font-weight: var(--w-medium);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-tight);
		text-wrap: balance;
		overflow-wrap: break-word;
		min-width: 0;
	}
	.staged .words,
	.staged .w {
		color: var(--pub-on-stage);
	}
	.staged .words :global(a) {
		color: var(--pub-on-stage);
	}
	/* Script and motion allowed: unlit words are quiet-on-stage, lit ones on-stage (--lit, 0 to 100). */
	:global(html.js:not(.calm)) .staged .w {
		color: color-mix(
			in srgb,
			var(--pub-on-stage) calc(var(--lit, 0) * 1%),
			var(--pub-quiet-on-stage)
		);
	}
	/* The picture: full width at rest. The frame's height is fixed, so growing it moves nothing. */
	.pic {
		--pic-h: clamp(15rem, 44svh, 24rem);
		min-width: 0;
	}
	.frame {
		position: relative;
		height: var(--pic-h);
		overflow: hidden;
		background: var(--pub-stage);
		clip-path: inset(var(--iy, 0) var(--ix, 0) round var(--rad, 0));
	}
	.frame img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		transform: scale(var(--sc, 1));
	}
	/* Script and motion allowed: a rounded card (--g 0) that grows to the full band (--g 1). */
	:global(html.js:not(.calm)) .staged .pic {
		--g: 0;
		--k: calc(1 - var(--g));
	}
	:global(html.js:not(.calm)) .staged .frame {
		--ix: calc(var(--k) * 12%);
		--iy: calc(var(--k) * 10%);
		--rad: calc(var(--k) * var(--r-xl));
	}
	:global(html.js:not(.calm)) .staged .frame img {
		--sc: calc(1 + var(--k) * 0.1);
		will-change: transform;
	}
	.staged .closing {
		padding-inline: var(--pub-gutter);
		color: var(--pub-on-stage);
		max-width: 14em;
		text-align: left;
	}

	@media (min-width: 1024px) {
		.staged .track {
			padding-block: var(--s-16) var(--s-16);
		}
		.staged .eyebrow {
			text-align: center;
		}
		.staged .sentence {
			margin-inline: auto;
			text-align: center;
		}
		.staged .closing {
			margin-inline: auto;
			text-align: center;
			max-width: 16em;
		}
		.pic {
			--pic-h: clamp(16rem, 34svh, 22rem);
		}
	}
</style>
