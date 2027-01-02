<script lang="ts">
	// "Why it matters": a few big sentences. With NO photos it is today's light layout: plain page
	// colour, one sentence per screen, each word grey (--pub-quiet) turning ink as it crosses about
	// 65% of the screen height. With photos (block.photos has one that resolves) it becomes a dark,
	// media-backed stage: a sticky full-screen stage in a tall track (CSS sticky, no pin, no snap),
	// one sentence at a time over its dimmed photo, words lighting as the sentence is scrolled, the
	// closing line last. Then the next section's colour climbs the stage in five steps (three on
	// phones) BEHIND the closing line, which stays where it is and turns to that colour's own ink as
	// each step passes it, so the screen is never empty and the next heading arrives under the line.
	// One rAF-coalesced scroll handler, no GSAP (maths in src/lib/blocks/statement.ts). Without
	// script or with reduced motion the staged block is a simple dark section: each sentence stacked
	// on its dimmed photo, every word lit, no sticky, no steps. Screen readers get each sentence once
	// (visually hidden text, the word spans are aria-hidden); a line holding a link is drawn whole so
	// the link stays real. DESIGN.md "Statement over film with the stepped hand-off".
	import { onMount } from 'svelte';
	import '../public/round-edge.css';
	import { page } from '$app/state';
	import { parseInline } from '#lib/blocks/inline.js';
	import { resolvePhoto } from '#lib/blocks/photos.js';
	import {
		handoff,
		inkPercent,
		lineWords,
		litLevel,
		sentenceLevel,
		stageBeat,
		stairs,
		trackProgress,
		trackVh
	} from '#lib/blocks/statement.js';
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
	// The staged version needs at least one photo that resolves.
	const staged = $derived(items.some((it) => !!it.photo));
	const closingPhoto = $derived(items.findLast((it) => !!it.photo)?.photo);
	const n = $derived(items.length);

	let root = $state<HTMLElement>();
	let track = $state<HTMLElement>();

	onMount(() => {
		if (!root) return;
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		const host = root;
		return staged ? enhanceStage(host) : enhanceLight(host);
	});

	/** The light layout: words light as they cross the screen. */
	function enhanceLight(host: HTMLElement) {
		const rows = [...host.querySelectorAll<HTMLElement>('[data-words]')].map((line) => {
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
		update();
		addEventListener('scroll', schedule, { passive: true });
		addEventListener('resize', schedule);
		return () => {
			cancelAnimationFrame(frame);
			removeEventListener('scroll', schedule);
			removeEventListener('resize', schedule);
		};
	}

	/** The staged layout: sticky stage, sentence by scroll, then the stepped hand-off. */
	function enhanceStage(host: HTMLElement) {
		const trackEl = track;
		if (!trackEl) return;
		const beats = [...host.querySelectorAll<HTMLElement>('[data-beat]')];
		const rows = beats.map((beat) => {
			const els = [...beat.querySelectorAll<HTMLElement>('[data-w]')];
			return { els, seen: els.map(() => -1) };
		});
		const next = host.querySelector<HTMLElement>('.next');
		const phone = matchMedia('(max-width: 719.98px)');
		let shown = -1;
		let cut = '';
		let frame = 0;

		function update() {
			frame = 0;
			const rect = trackEl!.getBoundingClientRect();
			const p = trackProgress(rect.top, rect.height, innerHeight);
			const beat = stageBeat(p, n);
			if (beat !== shown) {
				shown = beat;
				beats.forEach((el, i) => {
					el.classList.toggle('on', i === beat);
					el.toggleAttribute('inert', i !== beat);
				});
			}
			rows.forEach((row, i) => {
				row.els.forEach((el, w) => {
					const level = sentenceLevel(p, n, i, w, row.els.length);
					if (row.seen[w] !== level) {
						row.seen[w] = level;
						el.style.setProperty('--lit', String(inkPercent(level)));
					}
				});
			});
			const shape = stairs(handoff(p, n), phone.matches ? 3 : 5);
			if (next && shape !== cut) {
				cut = shape;
				next.style.clipPath = shape;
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
			beats.forEach((el) => {
				el.classList.remove('on');
				el.removeAttribute('inert');
			});
			next?.style.removeProperty('clip-path');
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

{#snippet backdrop(photo: NonNullable<(typeof items)[number]['photo']>)}
	<img
		class="bg"
		src={photoSrc(photo)}
		srcset={photoSrcset(photo)}
		sizes="100vw"
		alt=""
		width={photo.width}
		height={photo.height}
		loading="lazy"
		decoding="async"
		style:object-position={photo.position}
	/>
	<span class="dim" aria-hidden="true"></span>
{/snippet}

{#if staged}
	<section
		class="st staged"
		data-no-reveal
		id={block.id}
		aria-labelledby={headId}
		bind:this={root}
		style:--tv={trackVh(n)}
	>
		<div class="track edge-top" bind:this={track}>
			<div class="stage">
				<p class="eyebrow">{block.eyebrow}</p>
				{#each items as item, i (i)}
					<div class="beat" class:on={i === 0} data-beat={i}>
						{#if item.photo}{@render backdrop(item.photo)}{/if}
						<div class="sentence">{@render sentence(item)}</div>
					</div>
				{/each}
				<div class="beat" data-beat={n}>
					{#if closingPhoto}{@render backdrop(closingPhoto)}{/if}
					<h2 id={headId} class="closing pub-display-2">{block.closing}</h2>
				</div>
				<!-- The next section's ground with the closing line in its own ink, cut to the steps. -->
				<div class="next" aria-hidden="true">
					<p class="closing pub-display-2">{block.closing}</p>
				</div>
			</div>
		</div>
	</section>
{:else}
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
					{@render sentence(item)}
				</div>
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
			border-radius: var(--r-lg);
			opacity: 0.12;
			transform: translate(-50%, -50%);
			pointer-events: none;
		}
	}

	/* ---- Staged (photos): dark, full bleed, media backed ---- */
	/* Without script or with reduced motion: a plain dark section, each sentence stacked on its
	   dimmed photo, every word lit, no sticky and no columns. */
	.staged {
		padding: 0;
		background: transparent;
	}
	.staged .track {
		position: relative;
		width: 100vw;
		margin-inline: calc(50% - 50vw);
		background: var(--pub-stage);
		color: var(--pub-on-stage);
	}
	.staged .stage {
		position: relative;
		overflow: hidden;
		padding-block: var(--pub-section) 0;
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
	.beat {
		position: relative;
		isolation: isolate;
		display: grid;
		align-items: center;
		min-height: 70svh;
		padding: var(--s-12) var(--pub-gutter);
		font-family: var(--sans);
	}
	.beat .bg {
		position: absolute;
		inset: 0;
		z-index: -2; /* raw-ok: stacking order against the next section or a sibling layer inside this component */
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	/* The scrim: strong enough that the quiet colour stays AA over any picture. */
	.beat .dim {
		position: absolute;
		inset: 0;
		z-index: -1;
		background: color-mix(in srgb, var(--pub-stage) 84%, transparent);
	}
	.sentence {
		max-width: 16em;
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
	.staged .closing {
		color: var(--pub-on-stage);
		max-width: 14em;
		text-align: left;
	}
	.next {
		display: none;
	}

	/* Script allowed and motion allowed (html.js, not .calm: set before first paint in app.html): the stage sticks inside a tall track, one beat at a time. */
	:global(html.js:not(.calm)) .staged .track {
		overflow: clip;
		height: calc(var(--tv, 5.5) * 100svh);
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
	:global(html.js:not(.calm)) .staged .stage {
		position: sticky;
		top: 0;
		height: 100svh;
		padding: 0;
	}
	:global(html.js:not(.calm)) .staged .eyebrow {
		position: absolute;
		z-index: 2;
		top: calc(var(--topline-h, 64px) + var(--s-4));
		left: 0;
		right: 0;
		margin: 0;
	}
	:global(html.js:not(.calm)) .staged .beat {
		position: absolute;
		inset: 0;
		min-height: 0;
		opacity: 0;
		pointer-events: none;
		transition: opacity var(--dur-3) var(--ease-out, ease-out);
	}
	:global(html.js:not(.calm)) .staged .beat.on {
		opacity: 1;
		pointer-events: auto;
	}
	:global(html.js:not(.calm)) .staged .w {
		color: color-mix(
			in srgb,
			var(--pub-on-stage) calc(var(--lit, 0) * 1%),
			var(--pub-quiet-on-stage)
		);
	}
	/* The hand-off: the next section's ground over the whole stage, cut to rising steps by script
	   (flat on the floor until then). It holds the closing line in exactly the same place, in that
	   ground's own ink, so the words stand still while the colour changes behind them. */
	:global(html.js:not(.calm)) .staged .next {
		position: absolute;
		inset: 0;
		z-index: 4; /* raw-ok: stacking order against the next section or a sibling layer inside this component */
		display: grid;
		align-items: center;
		padding: var(--s-12) var(--pub-gutter);
		background: var(--next);
		color: var(--next-ink);
		clip-path: inset(100% 0 0);
		will-change: clip-path;
		pointer-events: none;
	}
	.staged .next .closing {
		color: inherit;
	}
	/* What comes next is light (--pub-tint) unless its section says it stands on the navy. */
	.st.staged {
		--next: var(--pub-tint);
		--next-ink: var(--pub-ink);
	}
	.st.staged:has(+ :global([data-ground='stage'])) {
		--next: var(--pub-stage);
		--next-ink: var(--pub-on-stage);
	}
	/* The next section rides up over the foot of the stage, under the closing line, so its heading
	   arrives as the steps finish. It takes the steps' colour so the hand-off reads as one surface. */
	:global(html.js:not(.calm)) .st.staged {
		margin-bottom: -30svh;
	}
	:global(html.js:not(.calm)) .st.staged + :global(section) {
		position: relative;
		z-index: 5; /* raw-ok: stacking order against the next section or a sibling layer inside this component */
		background: var(--pub-tint);
	}
	:global(html.js:not(.calm)) .st.staged + :global(section[data-ground='stage']) {
		background: var(--pub-stage);
	}

	@media (min-width: 1024px) {
		.staged .eyebrow {
			text-align: center;
		}
		.staged .beat,
		.staged .next {
			justify-items: center;
		}
		.staged .sentence {
			text-align: center;
		}
		.staged .closing {
			text-align: center;
			max-width: 16em;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.staged .beat {
			transition: none;
		}
	}
</style>
