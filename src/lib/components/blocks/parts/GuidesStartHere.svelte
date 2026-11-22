<script lang="ts">
	// Learn: one start-here video per job, as big cards.
	import type { GuidesBlock } from '#lib/blocks/types.js';
	import Icon from '#lib/components/Icon.svelte';
	import { Card, SectionHeader } from '#lib/components/ui/index.js';
	import { jobs } from '#lib/content/hub.js';
	import { jobIcon } from '#lib/content/jobs.js';
	import { guideLength, startHere } from '#lib/content/learn.js';

	let { block }: { block: GuidesBlock } = $props();
	const headId = $derived(`${block.id}-h`);
</script>

<section class="block" aria-labelledby={headId}>
	<SectionHeader id={headId} title={block.title} lede={block.lede} link={block.link ?? undefined} />
	<div class="start">
		{#each jobs as job (job.key)}
			{@const g = startHere(job.key)}
			{#if g}
				<Card href={g.href} job={job.key}>
					<div class="start-top">
						<span
							class="job-ic"
							style:color="var(--{job.key})"
							style:background="var(--{job.key}bg)"
						>
							<Icon name={jobIcon[job.key]} size={26} />
						</span>
						<span class="job-name">{job.name}</span>
					</div>
					<h3 class="start-title">
						{g.title}<span class="visually-hidden"> (opens YouTube in a new tab)</span>
					</h3>
					<p class="start-blurb">{g.blurb}</p>
					<p class="start-meta">
						<span class="play" aria-hidden="true"><Icon name="play" size={18} /></span>
						Watch, {guideLength(g.minutes)}
						<span class="out"><Icon name="external" size={18} /></span>
					</p>
				</Card>
			{/if}
		{/each}
	</div>
</section>

<style>
	.block {
		display: grid;
		gap: var(--s-5);
		margin-bottom: var(--s-12);
	}
	.start {
		display: grid;
		gap: var(--s-4);
	}
	.start-top {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		padding-top: var(--s-1);
	}
	.job-ic {
		display: inline-grid;
		place-items: center;
		width: 48px;
		height: 48px;
		border-radius: var(--r-md);
	}
	.job-name {
		font-weight: 700;
		font-size: var(--t-md);
		color: var(--ink);
	}
	.start-title {
		font-family: var(--serif);
		font-weight: 600;
		font-size: var(--t-lg);
		line-height: 1.2;
		color: var(--ink);
	}
	.start-blurb {
		font-size: var(--t-base);
		line-height: 1.5;
		color: var(--ink2);
	}
	.start-meta {
		margin-top: auto;
		display: flex;
		align-items: center;
		gap: var(--s-2);
		font-weight: 700;
		color: var(--acc);
	}
	.play {
		display: inline-grid;
		place-items: center;
		width: 36px;
		height: 36px;
		border-radius: var(--r-pill);
		background: var(--acc);
		color: var(--sf);
		transition: transform var(--dur-2) var(--ease-spring);
	}
	.out {
		margin-left: auto;
		display: inline-flex;
		color: var(--ink3);
	}
	@media (hover: hover) {
		.start :global(a:hover .play) {
			transform: scale(1.08);
		}
	}

	@media (min-width: 640px) {
		.start {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	@media (min-width: 1440px) {
		.start {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}
</style>
