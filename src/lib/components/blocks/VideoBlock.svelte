<script lang="ts">
	// The live stream: the Subsplash player (liveEmbedUrl in hub.ts) or, without one, a big
	// link to the stream; beside it a card for when the stream does not show.
	import type { VideoBlock } from '#lib/blocks/types.js';
	import Icon from '#lib/components/Icon.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import { clipReveal } from '#lib/components/public/page-motion.js';
	import { liveEmbedUrl, subsplash } from '#lib/content/hub.js';

	let { block }: { block: VideoBlock } = $props();
	const [liveLink, pastLink, youtubeLink] = $derived(block.buttons);
</script>

<div class="grid-main" id={block.id}>
	{#if liveEmbedUrl}
		<div class="player" use:clipReveal={{ parallax: false }}>
			<iframe
				src={liveEmbedUrl}
				title="Crestview live stream on Subsplash"
				loading="lazy"
				allow="autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-read; clipboard-write"
				referrerpolicy="strict-origin-when-cross-origin"
				allowfullscreen
			></iframe>
		</div>
	{:else}
		<a
			href={liveLink?.href ?? subsplash.liveUrl}
			class="tap stage"
			use:clipReveal={{ parallax: false }}
		>
			<span class="play" aria-hidden="true"><Icon name="play" size={36} /></span>
			<span class="stage-title">{block.stageTitle}</span>
			<span class="stage-sub">{block.stageText}</span>
		</a>
	{/if}

	<Card as="section" pad="lg" label={block.sideTitle}>
		<h2 class="side-h">{block.sideTitle}</h2>
		<p class="side-text">{block.sideText}</p>
		<div class="side-act">
			{#if liveLink}
				<Button href={liveLink.href} icon="live" full>{liveLink.label}</Button>
			{/if}
			{#if pastLink}
				<Button href={pastLink.href} variant="secondary" full>
					{pastLink.label}
				</Button>
			{/if}
			{#if youtubeLink}
				<Button href={youtubeLink.href} variant="quiet" iconEnd="external" full>
					{youtubeLink.label}
				</Button>
			{/if}
		</div>
		<p class="small">{block.note}</p>
	</Card>
</div>

<style>
	.player {
		position: relative;
		width: 100%;
		max-width: 80rem;
		aspect-ratio: 16 / 9;
		border-radius: var(--r-xl);
		overflow: hidden;
		background: var(--pub-stage);
		box-shadow: var(--e-2);
	}
	iframe {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		border: 0;
	}
	.stage {
		aspect-ratio: 16 / 9;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--pub-stack-1);
		padding: var(--pub-card-pad);
		width: 100%;
		max-width: 80rem;
		border-radius: var(--r-xl);
		background: var(--pub-stage);
		color: var(--pub-on-stage);
		text-align: center;
		text-decoration: none;
	}
	.play {
		display: grid;
		place-items: center;
		width: 80px;
		height: 80px;
		border-radius: var(--r-pill);
		background: var(--side-ink-strong);
		color: var(--chrome);
		transition: transform var(--dur-2) var(--ease-spring);
	}
	@media (hover: hover) {
		.stage:hover .play {
			transform: scale(1.06);
		}
	}
	.stage-title {
		font-family: var(--sans);
		font-weight: var(--w-semi);
		font-size: var(--pub-display-2);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-tight);
		text-wrap: balance;
	}
	.stage-sub {
		max-width: 28rem;
		color: var(--pub-quiet-on-stage);
		font-size: var(--pub-lede);
		line-height: var(--lh-body);
	}
	.side-h {
		font-family: var(--sans);
		font-weight: var(--w-semi);
		font-size: var(--t-2xl);
		letter-spacing: var(--track-tight);
	}
	.side-text {
		line-height: var(--lh-body);
		color: var(--ink2);
	}
	.side-act {
		display: grid;
		gap: var(--pub-grid-gap);
	}
	.small {
		font-size: var(--t-base);
		line-height: var(--lh-body);
		color: var(--ink3);
	}
</style>
