<script lang="ts">
	// "Your first Sunday" (home): a few steps on one hairline. Each step has a large quiet
	// numeral, its title, its words, the time as a small pill and, when set, a 4:3 picture above.
	// The line fills as the section scrolls past (scroll-linked scaleX on desktop, scaleY down the
	// left on a phone); the step the line has reached, or the one you hover or focus, is in full
	// ink and the others a little quieter (still AA). No picture = no frame, a finished design.
	// Times may use {streamTimes} (live from the rota). Without script, or with reduced motion,
	// the line is complete and every step is in full ink.
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { resolvePhoto } from '#lib/blocks/photos.js';
	import { fillTokens } from '#lib/blocks/tokens.js';
	import type { StepsBlock } from '#lib/blocks/types.js';
	import { thisSunday as fallbackSunday } from '#lib/content/hub.js';
	import { photoSrc, photoSrcset } from '#lib/content/photos.js';
	import Icon from '#lib/components/Icon.svelte';
	import { loadMotion } from '#lib/components/public/gsap.js';

	let { block }: { block: StepsBlock } = $props();
	const headId = $derived(`${block.id}-h`);
	const thisSunday = $derived(page.data.sunday ?? fallbackSunday);
	const streamTimes = $derived(
		thisSunday.services.map((s) => `${s.name} at ${s.time}`).join(' and ')
	);
	const steps = $derived(
		block.items.map((it, i) => ({
			title: it.title,
			text: it.text,
			num: String(i + 1).padStart(2, '0'),
			time: it.time ? fillTokens(it.time, { streamTimes }) : '',
			photo: resolvePhoto(it.photo, page.data.libraryPhotos)
		}))
	);

	let root = $state<HTMLElement>();
	let armed = $state(false);
	let progress = $state(0);
	let pointed = $state<number | null>(null);
	const active = $derived(
		pointed ?? Math.min(steps.length - 1, Math.floor(progress * steps.length))
	);

	onMount(() => {
		const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
		if (matchMedia('(prefers-reduced-motion: reduce)').matches || nav.connection?.saveData) return;
		let alive = true;
		let mm: { revert: () => void } | undefined;
		loadMotion()
			.then(({ gsap }) => {
				if (!alive || !root) return;
				const el = root;
				const m = gsap.matchMedia();
				mm = m;
				m.add('(prefers-reduced-motion: no-preference)', () => {
					armed = true;
					gsap.to(
						{},
						{
							scrollTrigger: {
								trigger: el,
								start: 'top 72%',
								end: 'bottom 62%',
								scrub: true,
								onUpdate: (self) => {
									progress = self.progress;
									el.style.setProperty('--p', self.progress.toFixed(4));
								}
							}
						}
					);
					return () => {
						armed = false;
						el.style.removeProperty('--p');
					};
				});
				// Gentle parallax on the pictures, desktop only (the frame clips the extra height).
				m.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
					el.querySelectorAll<HTMLElement>('[data-par]').forEach((img) => {
						gsap.fromTo(
							img,
							{ yPercent: -5 },
							{
								yPercent: 5,
								ease: 'none',
								scrollTrigger: {
									trigger: img.parentElement,
									start: 'top bottom',
									end: 'bottom top',
									scrub: true
								}
							}
						);
					});
				});
			})
			.catch(() => {});
		return () => {
			alive = false;
			mm?.revert();
		};
	});
</script>

<section class="day" id={block.id} aria-labelledby={headId} bind:this={root}>
	{#if block.title}<h2 id={headId} class="pub-display-2">{block.title}</h2>{/if}
	<ol class:armed style:--n={steps.length}>
		{#each steps as s, i (i)}
			<li
				class:on={armed && active === i}
				onmouseenter={() => (pointed = i)}
				onmouseleave={() => (pointed = null)}
				onfocusin={() => (pointed = i)}
				onfocusout={() => (pointed = null)}
			>
				{#if s.photo}
					<div class="frame">
						<img
							data-par
							src={photoSrc(s.photo, 1200)}
							srcset={photoSrcset(s.photo)}
							sizes="(min-width: 1024px) 30vw, 80vw"
							alt={s.photo.alt}
							width={s.photo.width}
							height={s.photo.height}
							loading="lazy"
							decoding="async"
							style:object-position={s.photo.position}
						/>
					</div>
				{/if}
				<span class="num" aria-hidden="true">{s.num}</span>
				<h3 class="pub-title">{s.title}</h3>
				<p>{s.text}</p>
				{#if s.time}
					<span class="pill"><Icon name="clock" size={16} />{s.time}</span>
				{/if}
			</li>
		{/each}
	</ol>
</section>

<style>
	.day {
		display: grid;
		gap: var(--pub-stack-2);
		padding-block: var(--pub-section);
		scroll-margin-top: var(--pub-anchor);
		min-width: 0;
	}
	/* Before script runs the line is drawn empty (never a jump), and only when script and motion
	   are both on. */
	:global(html.js:not(.calm)) .day {
		--p: 0;
	}
	h2 {
		color: var(--pub-ink);
		overflow-wrap: break-word;
	}
	ol {
		position: relative;
		list-style: none;
		margin: 0;
		padding: 0 0 0 var(--s-6);
		display: grid;
		gap: var(--s-10);
	}
	/* The line: a quiet track and an ink fill. Phone: down the left. */
	ol::before,
	ol::after {
		content: '';
		position: absolute;
		left: 0;
		top: 0;
		bottom: 0;
		width: 2px;
		border-radius: var(--r-hair);
	}
	ol::before {
		background: var(--pub-rule);
	}
	ol::after {
		background: var(--pub-ink);
		transform: scaleY(var(--p, 1));
		transform-origin: top;
	}
	li {
		position: relative;
		display: grid;
		gap: var(--s-3);
		align-content: start;
		min-width: 0;
		color: var(--pub-ink);
		transition: color var(--dur-3) var(--ease-out);
	}
	/* A node where each step meets the line. */
	li::before {
		content: '';
		position: absolute;
		left: calc(-1 * var(--s-6) - var(--s-1));
		top: var(--s-1h);
		width: 10px;
		height: 10px;
		border-radius: 50%;
		background: var(--pub-quiet);
		transition: background-color var(--dur-3) var(--ease-out);
	}
	.frame {
		overflow: hidden;
		border-radius: var(--r-xl);
		position: relative;
		aspect-ratio: 4 / 3;
		background: var(--pub-tint);
		margin-bottom: var(--s-2);
	}
	img {
		position: absolute;
		left: 0;
		top: -8%;
		width: 100%;
		height: 116%;
		object-fit: cover;
	}
	.num {
		font-size: var(--pub-display-2);
		font-weight: var(--w-medium);
		line-height: var(--lh-none);
		letter-spacing: var(--track-tight);
		color: inherit;
		font-variant-numeric: tabular-nums;
	}
	h3 {
		color: inherit;
		overflow-wrap: break-word;
	}
	p {
		margin: 0;
		max-width: 28em;
		letter-spacing: var(--track-head);
		text-wrap: pretty;
		color: inherit;
		line-height: var(--lh-body);
		overflow-wrap: break-word;
	}
	.pill {
		justify-self: start;
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		margin-top: var(--s-2);
		padding: var(--s-1) var(--s-3);
		border: 1px solid var(--pub-rule);
		border-radius: var(--r-pill);
		color: var(--pub-ink);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	/* The step the line has reached (or you point at) stays in full ink; the others are a little
	   quieter. --pub-quiet is the lightest text allowed (AA). Phone line too. */
	:global(html.js:not(.calm)) ol:not(.armed) li:not(:first-child),
	ol.armed li:not(.on) {
		color: var(--pub-quiet);
	}
	:global(html.js:not(.calm)) ol:not(.armed) li:first-child::before,
	ol.armed li.on::before {
		background: var(--pub-ink);
	}
	:global(html.js:not(.calm)) ol:not(.armed) li:not(:first-child) .pill,
	ol.armed li:not(.on) .pill {
		color: var(--pub-quiet);
	}
	@media (min-width: 1024px) {
		ol {
			grid-template-columns: repeat(var(--n, 3), minmax(0, 1fr));
			gap: var(--s-8);
			padding: var(--s-8) 0 0;
		}
		ol::before,
		ol::after {
			inset: 0 0 auto 0;
			width: auto;
			height: 2px;
		}
		ol::after {
			transform: scaleX(var(--p, 1));
			transform-origin: left;
		}
		li::before {
			left: 0;
			top: calc(-1 * var(--s-8) - var(--s-1));
		}
	}
	@media (prefers-reduced-motion: reduce) {
		li,
		li::before {
			transition: none;
		}
	}
</style>
