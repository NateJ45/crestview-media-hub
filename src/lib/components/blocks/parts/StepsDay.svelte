<script lang="ts">
	// "Your first Sunday" (home): a few steps along a line, each with a quiet numeral, an
	// optional 16:9 picture, a title, its words and (when set) the time as a small pill. From
	// 1024px the steps are equal cards in a row joined by a hairline through the numerals; on a
	// phone a 2px line runs down the left. No picture = the numeral on a tint card, a finished
	// design. Times may use {streamTimes} (live from the rota, as the hero does). Nothing moves.
	import { page } from '$app/state';
	import { resolvePhoto } from '#lib/blocks/photos.js';
	import { fillTokens } from '#lib/blocks/tokens.js';
	import type { StepsBlock } from '#lib/blocks/types.js';
	import { thisSunday as fallbackSunday } from '#lib/content/hub.js';
	import { photoSrc, photoSrcset } from '#lib/content/photos.js';
	import Icon from '#lib/components/Icon.svelte';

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
</script>

<section class="day" id={block.id} aria-labelledby={headId}>
	{#if block.title}<h2 id={headId} class="pub-display-2">{block.title}</h2>{/if}
	<ol style:--n={steps.length}>
		{#each steps as s, i (i)}
			<li>
				<span class="num" aria-hidden="true">{s.num}</span>
				<div class="card">
					{#if s.photo}
						<img
							src={photoSrc(s.photo, 1200)}
							srcset={photoSrcset(s.photo)}
							sizes="(min-width: 1024px) 30vw, 90vw"
							alt={s.photo.alt}
							width={s.photo.width}
							height={s.photo.height}
							loading="lazy"
							decoding="async"
							style:object-position={s.photo.position}
						/>
					{/if}
					<div class="words">
						<h3>{s.title}</h3>
						<p>{s.text}</p>
						{#if s.time}
							<span class="pill"><Icon name="clock" size={16} />{s.time}</span>
						{/if}
					</div>
				</div>
			</li>
		{/each}
	</ol>
</section>

<style>
	.day {
		display: grid;
		gap: var(--s-8);
		padding-block: var(--pub-section);
		scroll-margin-top: var(--sticky-top);
		min-width: 0;
	}
	h2 {
		color: var(--pub-ink);
		overflow-wrap: break-word;
	}
	ol {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-8);
		border-left: 2px solid var(--pub-rule);
	}
	li {
		position: relative;
		display: grid;
		gap: var(--s-3);
		min-width: 0;
		padding-left: var(--s-5);
	}
	.num {
		font-size: var(--pub-display-2);
		font-weight: 500;
		line-height: 1;
		letter-spacing: -0.025em;
		color: var(--pub-quiet);
		font-variant-numeric: tabular-nums;
	}
	.card {
		display: grid;
		gap: var(--s-4);
		min-width: 0;
		overflow: hidden;
		border-radius: var(--r-xl);
		background: var(--pub-tint);
	}
	img {
		display: block;
		width: 100%;
		aspect-ratio: 16 / 9;
		object-fit: cover;
	}
	.words {
		display: grid;
		gap: var(--s-2);
		align-content: start;
		padding: var(--s-4) var(--s-5) var(--s-5);
	}
	h3 {
		margin: 0;
		font-size: clamp(1.25rem, 1.6vw, 1.625rem);
		font-weight: 500;
		line-height: 1.15;
		letter-spacing: -0.015em;
		text-wrap: balance;
		color: var(--pub-ink);
		overflow-wrap: break-word;
	}
	p {
		margin: 0;
		letter-spacing: -0.01em;
		text-wrap: pretty;
		color: var(--pub-ink);
		line-height: 1.5;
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
		border-radius: 999px;
		background: var(--pub-paper);
		color: var(--pub-ink);
		font-size: var(--t-sm);
		font-weight: 600;
	}
	/* A dot where each phone step meets the line. */
	li::before {
		content: '';
		position: absolute;
		left: -7px;
		top: calc(var(--pub-display-2) / 2 - 6px);
		width: 12px;
		height: 12px;
		border-radius: 50%;
		background: var(--pub-quiet);
	}
	@media (min-width: 1024px) {
		ol {
			grid-template-columns: repeat(var(--n, 3), minmax(0, 1fr));
			gap: var(--s-6);
			border-left: 0;
		}
		li {
			padding-left: 0;
			grid-template-rows: auto 1fr;
			gap: var(--s-4);
		}
		li::before {
			display: none;
		}
		/* The hairline runs from each numeral to the next card. */
		.num {
			display: flex;
			align-items: center;
			gap: var(--s-4);
		}
		.num::after {
			content: '';
			flex: 1;
			height: 2px;
			background: var(--pub-rule);
			margin-right: calc(-1 * var(--s-6));
		}
		li:last-child .num::after {
			display: none;
		}
		.card {
			height: 100%;
			align-content: start;
		}
	}
</style>
