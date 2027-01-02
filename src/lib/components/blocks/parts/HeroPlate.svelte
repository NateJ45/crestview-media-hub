<script lang="ts">
	// The Creative page's cover (public lift step 10, 2026-12-12): a dark plate with the title set
	// to one side, calm, and one large picture beside it with nothing laid over it (above it under
	// 1024px: this team's page opens on a picture). The button, then the two jobs, each with its
	// colour as a small bar and the name in plain text.
	// Patterns from Details: a title off to one side beside a plate of work (Simon Holm, Martin
	// Briceno), a numbered ruled list (PDA). No film, no scrim, no motion. DESIGN.md "Portfolio page".
	import { page } from '$app/state';
	import { resolvePhoto } from '#lib/blocks/photos.js';
	import type { HeroBlock } from '#lib/blocks/types.js';
	import PhotoPlaceholder from '#lib/components/PhotoPlaceholder.svelte';
	import Icon from '#lib/components/Icon.svelte';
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
		{#if marks.length}
			<ul class="marks" aria-label="The two jobs">
				{#each marks as m (m.job)}
					<li style:--c="var(--{m.job}solid)">
						<a class="mark" href={m.href}>
							<span class="bar" aria-hidden="true"></span>
							<span class="mname">{nameOf(m.job)}</span>
							<span class="mtext">{m.text}</span>
							<span class="mgo" aria-hidden="true"><Icon name="arrow-down" size={18} /></span>
						</a>
					</li>
				{/each}
			</ul>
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
		padding: calc(var(--topline-h) + var(--s-4)) var(--pub-gutter) var(--pub-section-tight);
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
		width: 100%;
		max-width: 34rem;
	}
	/* The line sits between two targets 9px apart (ui:space), not against either. */
	.marks li {
		padding-block: var(--s-1);
		border-top: var(--ring-w-1) solid color-mix(in srgb, var(--pub-on-stage) 24%, transparent);
	}
	.marks li:last-child {
		border-bottom: var(--ring-w-1) solid color-mix(in srgb, var(--pub-on-stage) 24%, transparent);
	}
	.mark {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		column-gap: var(--s-3);
		align-items: baseline;
		min-height: var(--tap);
		padding-block: var(--s-2);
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
		grid-area: 2 / 2;
		font-size: var(--t-sm);
		color: var(--pub-quiet-on-stage);
	}
	.mgo {
		display: inline-flex;
		grid-area: 1 / 3 / span 2;
		align-self: center;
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
		order: -1;
		position: relative;
		width: 100%;
		aspect-ratio: 3 / 2;
		max-height: 34svh;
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
			padding-block: calc(var(--topline-h) + var(--pub-section-tight)) var(--pub-section);
			padding-inline: max(
				var(--pub-gutter),
				calc((100vw - var(--pub-max)) / 2 + var(--pub-gutter))
			);
		}
		.pic {
			order: 0;
			aspect-ratio: 4 / 3;
			max-height: none;
		}
	}
</style>
