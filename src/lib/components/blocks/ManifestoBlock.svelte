<script lang="ts">
	// The manifesto (home): a still, full-screen photo, a pale panel that rises over it with a
	// soft curved crest (a small centred hump that spreads and flattens), then a narrow column of
	// big serif sentences that "ink in" with the scroll: each paragraph fades to faint, then its
	// letters darken left to right, the next paragraph following. Plain scroll maths in one
	// rAF-coalesced handler (src/lib/blocks/manifesto.ts); reduced motion: a flat edge and every
	// word fully dark at once. DESIGN.md "Public pages and blocks".
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import {
		crestClip,
		crestProgress,
		inkAt,
		inkProgress,
		letterCount,
		splitWords
	} from '#lib/blocks/manifesto.js';
	import { resolvePhoto } from '#lib/blocks/photos.js';
	import type { ManifestoBlock } from '#lib/blocks/types.js';
	import { photoSrc, photoSrcset } from '#lib/content/photos.js';

	let { block }: { block: ManifestoBlock } = $props();

	const photo = $derived(resolvePhoto(block.photo, page.data.libraryPhotos));
	const lines = $derived(
		block.lines
			.map((l) => l.trim())
			.filter(Boolean)
			.slice(0, 5)
	);
	const words = $derived(lines.map(splitWords));

	let root = $state<HTMLElement>();
	let pale = $state<HTMLElement>();
	let crest = $state<HTMLElement>();

	onMount(() => {
		if (!root || !pale || !crest) return;
		const mqCalm = matchMedia('(prefers-reduced-motion: reduce)');
		if (mqCalm.matches) return;
		const narrow = matchMedia('(max-width: 767.98px)');
		const paras = [...root.querySelectorAll<HTMLElement>('.ink')];
		const vis = paras.map((p) => p.querySelector<HTMLElement>('.vis'));
		const chars = paras.map((p) => [...p.querySelectorAll<HTMLElement>('.ch')]);
		const counts = chars.map((c) => c.length);
		const seen: number[][] = chars.map((c) => c.map(() => -1));
		const seenPara: number[] = paras.map(() => -1);
		let lastP = -1;
		let frame = 0;

		function update() {
			frame = 0;
			if (!pale || !crest) return;
			const H = innerHeight;
			// The crest: reverses on the way back up because it only reads the position.
			const p = Math.round(crestProgress(H, pale.getBoundingClientRect().top) * 1000) / 1000;
			if (p !== lastP) {
				lastP = p;
				crest.style.clipPath = crestClip(p, narrow.matches);
			}
			// The inking: first paragraph's top to last paragraph's bottom, 80% down the screen.
			if (!paras.length) return;
			const first = paras[0].getBoundingClientRect().top;
			const last = paras[paras.length - 1].getBoundingClientRect().bottom;
			const state = inkAt(inkProgress(first, last, H), counts);
			state.forEach((s, i) => {
				if (seenPara[i] !== s.opacity) {
					seenPara[i] = s.opacity;
					const v = vis[i];
					if (v) v.style.opacity = String(s.opacity);
				}
				s.letters.forEach((o, j) => {
					if (seen[i][j] !== o) {
						seen[i][j] = o;
						chars[i][j].style.opacity = String(o);
					}
				});
			});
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
	});
</script>

<section class="mf" id={block.id} bind:this={root}>
	<div class="track">
		<div class="stick">
			{#if photo}
				<img
					src={photoSrc(photo, 2400)}
					srcset={photoSrcset(photo)}
					sizes="100vw"
					alt={photo.alt}
					width={photo.width}
					height={photo.height}
					loading="lazy"
					decoding="async"
					style:object-position={photo.position}
				/>
			{/if}
		</div>
	</div>
	<div class="pale" bind:this={pale}>
		<div class="crest" bind:this={crest} aria-hidden="true"></div>
		<div class="col">
			{#each lines as text, i (i)}
				<p class="ink">
					<span class="visually-hidden">{text}</span>
					<span class="vis" aria-hidden="true">
						{#each words[i] as word, w (w)}<span class="word">
								{#each word as ch, c (c)}<span class="ch">{ch}</span>{/each}
							</span>{' '}{/each}
					</span>
				</p>
			{/each}
		</div>
	</div>
</section>

<style>
	.mf {
		position: relative;
	}
	/* The photo is sticky for 80svh of scroll, so the crest rises over a still picture. */
	.track {
		height: 180svh;
		background: var(--chrome);
	}
	.stick {
		position: sticky;
		top: 0;
		height: 100svh;
		min-height: 480px;
		overflow: hidden;
		background: var(--chrome);
	}
	.stick img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.pale {
		position: relative;
		z-index: 1;
		padding: clamp(5rem, 22svh, 12rem) var(--gutter) clamp(14rem, 55svh, 30rem); /* raw-ok: offset or padding tied to this element's own geometry, no space step */
		background: var(--bg);
		color: var(--ink);
	}
	/* The crest sits on top of the pale section; its clip-path is the hump (flat without script). */
	.crest {
		position: absolute;
		left: 0;
		right: 0;
		bottom: calc(100% - 1px);
		height: clamp(180px, 42svh, 460px);
		background: var(--bg);
		clip-path: inset(100% 0 0 0);
		pointer-events: none;
	}
	.col {
		max-width: 14em;
		margin-inline: auto;
		font-family: var(--sans);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-tight);
		font-size: var(--pub-statement);
		line-height: var(--lh-tight);
		text-align: center;
	}
	.ink {
		margin: 0 0 1.25em;
		text-wrap: balance;
	}
	.word {
		display: inline-block;
		white-space: nowrap;
	}

	@media (prefers-reduced-motion: reduce) {
		.track {
			height: 100svh;
		}
		.crest {
			display: none;
		}
	}
</style>
