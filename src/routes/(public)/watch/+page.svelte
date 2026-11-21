<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import PageIntro from '#lib/components/PageIntro.svelte';
	import { liveEmbedUrl, subsplash, thisSunday, youtubeChannelUrl } from '#lib/content/hub.js';

	const times = thisSunday.services.map((s) => `${s.name} at ${s.time}`).join(' and ');
</script>

<svelte:head><title>Watch live · Crestview Media Team</title></svelte:head>

<PageIntro title="Watch live" lede={`Both Sunday services stream live: ${times}.`} />

<div class="page-wrap">
	<div class="grid">
		{#if liveEmbedUrl}
			<div class="player">
				<iframe
					src={liveEmbedUrl}
					title="Crestview live stream on Subsplash"
					loading="lazy"
					allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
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
		<aside class="card">
			<h2>Can't see the stream?</h2>
			<p>Open it on Subsplash, or in the Crestview app on your phone or TV.</p>
			<a href={subsplash.liveUrl} class="tap btn primary">Open the live stream</a>
			<a href={subsplash.mediaUrl} class="tap btn ghost">Past services and sermons</a>
			<a href={youtubeChannelUrl} class="link">Crestview on YouTube</a>
			<p class="small">
				No sound? Check the volume on the player itself, then your phone or computer.
			</p>
		</aside>
	</div>
</div>

<style>
	.grid {
		display: grid;
		gap: 20px;
	}
	.player {
		position: relative;
		min-height: 420px;
		border-radius: 18px;
		overflow: hidden;
		background: var(--sf);
		box-shadow: var(--shadow);
	}
	iframe {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		border: 0;
	}
	.stage {
		min-height: 360px;
		border-radius: 18px;
		background: var(--band);
		color: #ffffff;
		text-decoration: none;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 12px;
		padding: 32px 24px;
		text-align: center;
		box-shadow: var(--shadow);
	}
	.play {
		width: 84px;
		height: 84px;
		border-radius: 999px;
		background: #ffffff;
		color: #032868;
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.stage-title {
		font-family: var(--serif);
		font-size: 26px;
		font-weight: 700;
	}
	.stage-sub {
		max-width: 36ch;
		color: #e4ebf6;
		line-height: 1.45;
	}
	.stage:focus-visible {
		outline-color: #ffffff;
	}
	.card {
		background: var(--sf);
		border-radius: 18px;
		box-shadow: var(--shadow);
		padding: 20px;
		display: flex;
		flex-direction: column;
		gap: 12px;
		align-self: start;
	}
	h2 {
		font-family: var(--serif);
		font-size: 22px;
		line-height: 1.3;
	}
	p {
		line-height: 1.5;
	}
	.small {
		font-size: 16px;
		color: var(--ink3);
	}
	.btn {
		min-height: 54px;
		border-radius: 999px;
		font-size: 17px;
		font-weight: 700;
		display: flex;
		align-items: center;
		justify-content: center;
		text-decoration: none;
	}
	.primary {
		background: var(--btn);
		color: var(--btnink);
	}
	.ghost {
		border: 2px solid var(--ln);
		color: var(--ink);
	}
	.link {
		min-height: 44px;
		display: flex;
		align-items: center;
		justify-content: center;
		font-weight: 700;
	}
	@media (min-width: 1024px) {
		.grid {
			grid-template-columns: minmax(0, 3fr) minmax(280px, 1fr);
			align-items: start;
		}
		.player {
			min-height: 0;
			aspect-ratio: 16 / 10;
		}
	}
</style>
