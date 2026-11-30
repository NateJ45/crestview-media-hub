<script lang="ts">
	// "Why it matters": a few big sentences on the plain page colour, one per screen. With
	// motion on, each word starts grey (--pub-quiet, still AA) and turns ink as it crosses about
	// 65% of the screen height, left to right, reversing on scroll up; strong phrases turn first.
	// One rAF-coalesced scroll handler, no GSAP (maths in src/lib/blocks/statement.ts). Without
	// script or with reduced motion all text is ink. Screen readers get each sentence once
	// (visually hidden text, the word spans are aria-hidden); a line holding a link is drawn
	// whole so the link stays a real link. From 1024px a block photo sits faintly behind its
	// sentence. DESIGN.md "Statement block (why it matters)".
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { parseInline } from '#lib/blocks/inline.js';
	import { resolvePhoto } from '#lib/blocks/photos.js';
	import { inkPercent, lineWords, litLevel } from '#lib/blocks/statement.js';
	import type { StatementBlock } from '#lib/blocks/types.js';
	import { photoSrc, photoSrcset } from '#lib/content/photos.js';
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

	let root = $state<HTMLElement>();

	onMount(() => {
		if (!root) return;
		const mqCalm = matchMedia('(prefers-reduced-motion: reduce)');
		if (mqCalm.matches) return;
		const rows = [...root.querySelectorAll<HTMLElement>('[data-words]')].map((line) => {
			const els = [...line.querySelectorAll<HTMLElement>('[data-w]')];
			return { els, strong: els.map((e) => e.dataset.w === 'strong'), seen: els.map(() => -1) };
		});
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
		}
		const schedule = () => {
			if (!frame) frame = requestAnimationFrame(update);
		};
		root.classList.add('live');
		update();
		addEventListener('scroll', schedule, { passive: true });
		addEventListener('resize', schedule);
		return () => {
			cancelAnimationFrame(frame);
			removeEventListener('scroll', schedule);
			removeEventListener('resize', schedule);
			root?.classList.remove('live');
		};
	});
</script>

<section class="st" id={block.id} aria-labelledby={headId} bind:this={root}>
	<p class="eyebrow">{block.eyebrow}</p>
	<div class="col">
		{#each items as item, i (i)}
			<div class="line">
				{#if item.photo}
					<img
						class="ph"
						src={photoSrc(item.photo)}
						srcset={photoSrcset(item.photo)}
						sizes="34rem"
						alt=""
						width={item.photo.width}
						height={item.photo.height}
						loading="lazy"
						decoding="async"
						style:object-position={item.photo.position}
					/>
				{/if}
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
			</div>
		{/each}
	</div>
	<h2 id={headId} class="closing pub-display-2">{block.closing}</h2>
</section>

<style>
	.st {
		padding-block: var(--pub-section);
		scroll-margin-top: var(--sticky-top);
		background: var(--pub-paper);
		color: var(--pub-ink);
		min-width: 0;
	}
	.eyebrow {
		margin: 0 0 var(--s-6);
		font-size: 0.875rem;
		font-weight: 600;
		color: var(--pub-accent);
	}
	.col {
		font-family: var(--sans);
		font-size: var(--pub-statement);
		font-weight: 600;
		line-height: 1.1;
		letter-spacing: -0.02em;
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
	:global(.st.live) .w {
		color: color-mix(in srgb, var(--pub-ink) calc(var(--lit, 0) * 1%), var(--pub-quiet));
	}
	.ph {
		display: none;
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
		.ph {
			position: absolute;
			z-index: 0;
			top: 50%;
			left: 50%;
			display: block;
			width: min(34rem, 70%);
			height: auto;
			aspect-ratio: 4 / 3;
			object-fit: cover;
			border-radius: var(--r-3, 12px);
			opacity: 0.12;
			transform: translate(-50%, -50%);
			pointer-events: none;
		}
	}
</style>
