<script lang="ts">
	// One free guide, linked out (never re-hosted). Whole card is the link; the job
	// badge, kind, length and whether it needs an account sit in words.
	import Icon from '#lib/components/Icon.svelte';
	import { Badge, Card } from '#lib/components/ui/index.js';
	import { jobs } from '#lib/content/hub.js';
	import { guideMeta, guideThumb, type Guide } from '#lib/content/learn.js';

	let { guide, showJobs = true }: { guide: Guide; showJobs?: boolean } = $props();

	const jobName = (k: string) =>
		k === 'general' ? 'Any job' : (jobs.find((j) => j.key === k)?.name ?? k);
	const thumb = $derived(guideThumb(guide.href));
	const primaryJob = $derived(guide.jobs.find((j) => j !== 'general'));
</script>

<Card href={guide.href} job={showJobs ? primaryJob : undefined}>
	{#if thumb}
		<span class="thumb" aria-hidden="true">
			<img src={thumb} alt="" loading="lazy" decoding="async" width="480" height="360" />
			<span class="play"><Icon name="play" size={22} /></span>
		</span>
	{/if}
	<div class="top">
		{#if showJobs}
			<span class="badges">
				{#each guide.jobs as j (j)}
					<Badge tone={j === 'general' ? 'neutral' : j} dot={j !== 'general'}>{jobName(j)}</Badge>
				{/each}
			</span>
		{/if}
		<span class="src">{guide.source}</span>
	</div>
	<h3 class="title">
		{guide.title}<span class="visually-hidden"> (opens {guide.source} in a new tab)</span>
	</h3>
	<p class="blurb">{guide.blurb}</p>
	<p class="meta">
		<Icon name={guide.kind === 'Video' ? 'play' : 'book'} size={18} />
		<span>{guideMeta(guide)}</span>
		<span class="out"><Icon name="external" size={18} /></span>
	</p>
</Card>

<style>
	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
	}
	.badges {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.src {
		font-size: var(--t-sm);
		color: var(--ink3);
	}
	/* The video still, large; it leans in on hover. */
	.thumb {
		position: relative;
		display: block;
		aspect-ratio: 16 / 9;
		overflow: hidden;
		border-radius: var(--r-md);
		background: var(--sf2);
	}
	.thumb img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		transition: transform var(--dur-3) var(--ease-out);
	}
	.play {
		position: absolute;
		left: var(--s-3);
		bottom: var(--s-3);
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		border-radius: var(--r-pill);
		background: var(--acc);
		color: #ffffff;
	}
	.title {
		font-family: var(--serif);
		font-size: var(--t-xl);
		font-weight: 600;
		line-height: 1.2;
		color: var(--ink);
	}
	.blurb {
		font-size: var(--t-base);
		line-height: 1.5;
		color: var(--ink2);
	}
	@media (prefers-reduced-motion: reduce) {
		.thumb img {
			transition: none;
		}
	}
	.meta {
		margin-top: auto;
		display: flex;
		align-items: center;
		gap: var(--s-2);
		font-size: var(--t-sm);
		font-weight: 600;
		color: var(--acc);
	}
	.out {
		margin-left: auto;
		display: inline-flex;
		transition: transform var(--dur-2) var(--ease-out);
	}
	@media (hover: hover) {
		:global(a:hover) > .meta .out {
			transform: translate(4px, -4px);
		}
		:global(a:hover) > .thumb img {
			transform: scale(1.05);
		}
	}
</style>
