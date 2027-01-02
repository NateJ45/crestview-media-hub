<script lang="ts">
	// The home hero, edge to edge: the story, one action, and (live) this Sunday.
	import { page } from '$app/state';
	import { resolvePhoto } from '#lib/blocks/photos.js';
	import type { HeroBlock } from '#lib/blocks/types.js';
	import Badge from '#lib/components/ui/Badge.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import {
		livestreamUrl,
		streamedService,
		thisSunday as fallbackSunday
	} from '#lib/content/hub.js';
	import { photoSrc, photoSrcset } from '#lib/content/photos.js';

	let { block }: { block: HeroBlock } = $props();
	const thisSunday = $derived(page.data.sunday ?? fallbackSunday);
	const photo = $derived(resolvePhoto(block.photo, page.data.libraryPhotos));
	const primary = $derived(block.buttons[0]);
	const second = $derived(block.buttons[1]);
	const live = $derived(streamedService(thisSunday.services));
	const toneOf = (key: string) => (key === 'Traditional' ? 'svcT' : 'svcC');
</script>

<section class="hero" id={block.id} aria-labelledby="hero-h">
	{#if photo}
		<img
			class="hero-img"
			data-vt-hero
			src={photoSrc(photo, 1200)}
			srcset={photoSrcset(photo)}
			sizes="100vw"
			alt={photo.alt}
			width={photo.width}
			height={photo.height}
			fetchpriority="high"
			style:object-position={photo.position}
		/>
	{/if}
	<div class="scrim" aria-hidden="true"></div>
	<div class="hero-in">
		<div class="hero-body">
			<h1 id="hero-h" class="pub-display-1">{block.title}</h1>
			<p class="hero-lede">{block.lede}</p>
			<div class="hero-act">
				{#if primary}
					<Button href={primary.href} size="lg" iconEnd="arrow-right">{primary.label}</Button>
				{/if}
				{#if second}
					<a class="hero-link tap" href={second.href}>{second.label}</a>
				{/if}
			</div>
		</div>

		{#if block.sunday === 'show'}
			<section class="sunday" aria-labelledby="sunday-h">
				<h2 id="sunday-h">
					{thisSunday.title}
					<span class="sunday-date">{thisSunday.date.split(',')[0]}</span>
				</h2>
				<ul class="services">
					{#each thisSunday.services as s (s.name)}
						<li>
							<span class="svc-time">{s.time}</span>
							<span class="svc-text">
								<Badge tone={toneOf(s.key)} dot>{s.name}</Badge>
								<span class="svc-room">{s.room}{s.streamed ? ', live stream too' : ''}</span>
							</span>
						</li>
					{/each}
				</ul>
				{#if thisSunday.sermonPassage}
					<p class="passage"><strong>Sermon passage:</strong> {thisSunday.sermonPassage}</p>
				{/if}
				<div class="sun-act">
					{#if live && livestreamUrl}
						<Button href={livestreamUrl} variant="secondary" icon="play">Watch live</Button>
					{/if}
					<Button href="/this-sunday.ics" variant="quiet" icon="calendar">Add to calendar</Button>
				</div>
			</section>
		{/if}
	</div>
</section>

<style>
	/* ---------- First screen ---------- */
	.hero {
		position: relative;
		display: flex;
		flex-direction: column;
		justify-content: flex-end;
		min-height: max(560px, 100svh);
		overflow: hidden;
		background: var(--pub-stage);
		color: var(--pub-on-stage);
		isolation: isolate;
	}
	.hero-img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		object-position: 50% 30%;
		z-index: -2; /* raw-ok: stacking order against the next section or a sibling layer inside this component */
	}
	/* Stage colour rising from the bottom, so the words read on any part of the photo. */
	.scrim {
		position: absolute;
		inset: 0;
		z-index: -1;
		background: linear-gradient(
			180deg,
			color-mix(in srgb, var(--pub-stage) 18%, transparent) 0%,
			color-mix(in srgb, var(--pub-stage) 30%, transparent) 38%,
			color-mix(in srgb, var(--pub-stage) 94%, transparent) 100%
		);
	}
	.hero-in {
		display: grid;
		gap: var(--pub-stack-2);
		width: 100%;
		max-width: var(--pub-max);
		margin-inline: auto;
		padding: calc(var(--topline-h) + var(--pub-stack-3)) var(--pub-gutter)
			max(var(--pub-stack-2), var(--dock-clear));
	}
	.hero-body {
		display: grid;
		gap: var(--pub-stack-1);
		max-width: 52rem;
	}
	.hero-lede {
		margin: 0;
		max-width: 38rem;
		font-size: var(--pub-lede);
		line-height: var(--lh-body);
		letter-spacing: var(--track-head);
		text-wrap: pretty;
		color: var(--pub-on-stage);
	}
	.hero-act {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3) var(--s-5);
		margin-top: var(--s-2);
	}
	/* The primary button on the photo: white so it reads on any part of the image. */
	.hero-act :global(.btn.primary) {
		background: var(--white);
		color: var(--chrome);
	}
	.hero-link {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		color: var(--side-ink-strong);
		font-weight: var(--w-bold);
		font-size: var(--t-base);
		text-decoration: underline;
		text-underline-offset: 4px;
		text-decoration-thickness: 2px;
	}
	.hero-link:focus-visible {
		outline-color: var(--side-ink-strong);
	}

	/* This Sunday: a solid card on the photo, so the times are never hard to read. */
	.sunday {
		display: grid;
		gap: var(--s-3);
		padding: var(--pub-card-pad);
		border-radius: var(--r-lg);
		background: var(--sf);
		color: var(--ink);
		box-shadow: var(--e-3);
	}
	.sunday h2 {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--s-1) var(--s-3);
		font-size: var(--t-md);
		line-height: var(--lh-head);
	}
	.sunday-date {
		font-weight: var(--w-semi);
		color: var(--sky);
	}
	.services {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-2);
	}
	.services li {
		min-width: 0;
		flex-wrap: wrap;
		display: flex;
		align-items: center;
		gap: var(--s-4);
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--sf2);
	}
	.svc-time {
		font-size: var(--t-xl);
		font-weight: var(--w-bold);
		line-height: var(--lh-tight);
		font-variant-numeric: tabular-nums;
		color: var(--ink);
		min-width: 4.2ch;
	}
	.svc-text {
		display: grid;
		gap: var(--s-1);
		justify-items: start;
	}
	.svc-room {
		color: var(--ink2);
	}
	.passage {
		color: var(--ink2);
	}
	.passage strong {
		color: var(--ink);
	}
	.sun-act {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2) var(--s-3);
	}
	@media (min-width: 1024px) {
		.hero-in {
			grid-template-columns: minmax(0, 1fr) minmax(0, 23rem);
			align-items: end;
			gap: var(--pub-stack-3);
			padding: calc(var(--topline-h) + var(--pub-stack-3)) var(--pub-gutter) var(--pub-stack-2);
		}
	}
</style>
