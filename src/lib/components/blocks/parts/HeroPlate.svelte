<script lang="ts">
	// The Creative page's cover (public lift step 10, 2026-12-12): a dark plate with the title set
	// to one side, calm, and one large picture beside it with nothing laid over it. The two jobs
	// are named under the title, each with its colour as a small bar and the name in plain text.
	// Patterns from Details: a title off to one side beside a plate of work (Simon Holm, Martin
	// Briceno), a numbered ruled list (PDA). No film, no scrim, no motion. DESIGN.md "Portfolio page".
	import { page } from '$app/state';
	import { resolvePhoto } from '#lib/blocks/photos.js';
	import type { HeroBlock } from '#lib/blocks/types.js';
	import PhotoPlaceholder from '#lib/components/PhotoPlaceholder.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import { jobDetails } from '#lib/content/jobs.js';
	import { photoSrc, photoSrcset } from '#lib/content/photos.js';

	let { block }: { block: HeroBlock } = $props();
	const headId = $derived(`${block.id}-h`);
	const photo = $derived(resolvePhoto(block.photo, page.data.libraryPhotos));
	const marks = $derived(block.marks ?? []);
	const nameOf = (key: string) => jobDetails.find((j) => j.key === key)?.name ?? key;
	const primary = $derived(block.buttons[0]);
	const second = $derived(block.buttons[1]);
</script>

<section class="plate pub-on-stage" id={block.id} aria-labelledby={headId}>
	<div class="words">
		<h1 id={headId}>{block.title}</h1>
		{#if block.lede}<p class="lede">{block.lede}</p>{/if}
		{#if marks.length}
			<ul class="marks" aria-label="The two jobs">
				{#each marks as m (m.job)}
					<li style:--c="var(--{m.job}solid)">
						<a class="mark" href={m.href}>
							<span class="bar" aria-hidden="true"></span>
							<span class="mname">{nameOf(m.job)}</span>
							<span class="mtext">{m.text}</span>
						</a>
					</li>
				{/each}
			</ul>
		{/if}
		{#if primary || second}
			<div class="act">
				{#if primary}
					<Button href={primary.href} size="lg" iconEnd="arrow-right">{primary.label}</Button>
				{/if}
				{#if second}
					<Button href={second.href} variant="quiet" size="lg">{second.label}</Button>
				{/if}
			</div>
		{/if}
	</div>
	<div class="pic">
		{#if photo}
			<img
				src={photoSrc(photo, 1200)}
				srcset={photoSrcset(photo)}
				sizes="(min-width: 1024px) 58vw, 100vw"
				alt={photo.alt}
				width={photo.width}
				height={photo.height}
				fetchpriority="high"
				decoding="async"
				style:object-position={photo.position}
			/>
		{:else}
			<PhotoPlaceholder tone="photo" icon="camera" />
		{/if}
	</div>
</section>

<style>
	.plate {
		display: grid;
		gap: var(--pub-stack-2);
		width: 100%;
		padding: calc(var(--topline-h) + var(--pub-section-tight)) var(--pub-gutter) var(--pub-section);
		background: var(--pub-stage);
		color: var(--pub-on-stage);
		min-width: 0;
	}
	.words {
		display: grid;
		gap: var(--pub-stack-1);
		align-content: center;
		justify-items: start;
		min-width: 0;
	}
	h1 {
		margin: 0;
		font-size: var(--pub-statement);
		font-weight: var(--w-medium);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-tight);
		text-wrap: balance;
		overflow-wrap: break-word;
		hyphens: manual;
	}
	.lede {
		margin: 0;
		max-width: 34rem;
		font-size: var(--pub-lede);
		line-height: var(--lh-body);
		color: var(--pub-quiet-on-stage);
		text-wrap: pretty;
	}
	.marks {
		list-style: none;
		margin: var(--s-2) 0 0;
		padding: 0;
		display: grid;
		gap: var(--s-2);
		width: 100%;
		max-width: 34rem;
	}
	.marks li {
		border-top: var(--ring-w-1) solid color-mix(in srgb, var(--pub-on-stage) 24%, transparent);
		border-bottom: var(--ring-w-1) solid color-mix(in srgb, var(--pub-on-stage) 24%, transparent);
	}
	.mark {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		column-gap: var(--s-3);
		align-items: baseline;
		min-height: var(--tap);
		padding-block: var(--s-3);
		color: inherit;
		text-decoration: none;
	}
	.bar {
		grid-row: 1 / span 2;
		align-self: stretch;
		width: var(--s-1);
		border-radius: var(--r-pill);
		background: var(--c);
	}
	.mname {
		font-size: var(--t-lg);
		font-weight: var(--w-medium);
		letter-spacing: var(--track-head);
	}
	.mtext {
		font-size: var(--t-sm);
		color: var(--pub-quiet-on-stage);
	}
	.mark:hover .mname,
	.mark:focus-visible .mname {
		text-decoration: underline;
		text-underline-offset: 0.2em;
	}
	.mark:focus-visible {
		outline: 3px solid var(--pub-on-stage);
		outline-offset: 2px;
	}
	.act {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
		margin-top: var(--s-2);
	}
	.pic {
		position: relative;
		aspect-ratio: 4 / 3;
		overflow: hidden;
		border-radius: var(--r-lg);
		background: var(--ph);
		min-width: 0;
	}
	.pic img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.pic :global(.ph),
	.pic :global(.photo) {
		border-radius: 0;
	}

	@media (min-width: 1024px) {
		.plate {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
			gap: var(--pub-stack-3);
			align-items: center;
			max-width: none;
			padding-inline: max(
				var(--pub-gutter),
				calc((100vw - var(--pub-max)) / 2 + var(--pub-gutter))
			);
		}
		.pic {
			aspect-ratio: 4 / 3;
		}
	}
</style>
