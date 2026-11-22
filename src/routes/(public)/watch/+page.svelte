<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import { page } from '$app/state';
	import Icon from '#lib/components/Icon.svelte';
	import JoinPrompt from '#lib/components/public/JoinPrompt.svelte';
	import { Badge, Button, Card, PageHeader } from '#lib/components/ui/index.js';
	import {
		liveEmbedUrl,
		subsplash,
		thisSunday as fallbackSunday,
		youtubeChannelUrl
	} from '#lib/content/hub.js';
	const thisSunday = $derived(page.data.sunday ?? fallbackSunday);

	const times = $derived(thisSunday.services.map((s) => `${s.name} at ${s.time}`).join(' and '));
	const toneOf = (name: string) => (name === 'Traditional' ? 'svcT' : 'svcC');
</script>

<Seo
	title="Watch live"
	description="Watch the Crestview Sunday service live, or catch up on the latest message."
/>

<div class="page-wrap">
	<PageHeader title="Watch live" lede={`Both Sunday services stream live: ${times}.`}>
		{#snippet meta()}
			{#each thisSunday.services as s (s.name)}
				<Badge tone={toneOf(s.name)} dot>{s.name} {s.time}</Badge>
			{/each}
		{/snippet}
	</PageHeader>

	<div class="grid-main layout">
		{#if liveEmbedUrl}
			<div class="player">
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
			<a href={subsplash.liveUrl} class="tap stage">
				<span class="play" aria-hidden="true"><Icon name="play" size={36} /></span>
				<span class="stage-title">Watch on Subsplash</span>
				<span class="stage-sub">
					Opens the Crestview live stream. Before a service, it shows a countdown.
				</span>
			</a>
		{/if}

		<Card as="section" pad="lg" label="Can't see the stream?">
			<h2 class="side-h">Can't see the stream?</h2>
			<p class="side-text">Open it on Subsplash, or in the Crestview app on your phone or TV.</p>
			<div class="side-act">
				<Button href={subsplash.liveUrl} icon="live" full>Open the live stream</Button>
				<Button href={subsplash.mediaUrl} variant="secondary" full>
					Past services and sermons
				</Button>
				<Button href={youtubeChannelUrl} variant="quiet" iconEnd="external" full>
					Crestview on YouTube
				</Button>
			</div>
			<p class="small">
				No sound? Check the volume on the player itself, then on your phone or computer.
			</p>
		</Card>
	</div>

	<JoinPrompt
		primary={false}
		title="Someone like you makes this stream"
		lede="Every Sunday a few volunteers run the cameras and send the service out. You could be one of them."
	/>
</div>

<style>
	.layout {
		margin-bottom: var(--s-12);
	}
	.player {
		position: relative;
		aspect-ratio: 16 / 9;
		border-radius: var(--r-xl);
		overflow: hidden;
		background: var(--chrome);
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
		gap: var(--s-3);
		padding: var(--s-6);
		border-radius: var(--r-xl);
		background: var(--chrome);
		color: var(--side-ink-strong);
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
		font-family: var(--serif);
		font-weight: 600;
		font-size: var(--t-2xl);
	}
	.stage-sub {
		max-width: 28rem;
		color: var(--side-ink);
	}
	.side-h {
		font-family: var(--serif);
		font-weight: 600;
		font-size: var(--t-lg);
	}
	.side-text {
		line-height: 1.5;
		color: var(--ink2);
	}
	.side-act {
		display: grid;
		gap: var(--s-3);
	}
	.small {
		font-size: var(--t-base);
		line-height: 1.5;
		color: var(--ink3);
	}
</style>
