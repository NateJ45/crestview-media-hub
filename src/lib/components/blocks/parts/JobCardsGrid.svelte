<script lang="ts">
	// The jobs as cards (Creative page): the home job look. A tall picture with the job's name on
	// a scrim, a quiet fact list, and one button that opens "Try a Sunday" with that job picked.
	import { page } from '$app/state';
	import { resolvePhoto } from '#lib/blocks/photos.js';
	import type { JobCardsBlock } from '#lib/blocks/types.js';
	import Icon from '#lib/components/Icon.svelte';
	import JobEdit from './JobEdit.svelte';
	import PhotoPlaceholder from '#lib/components/PhotoPlaceholder.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import SectionHeader from '#lib/components/ui/SectionHeader.svelte';
	import { jobIcon } from '#lib/content/jobs.js';
	import { reveal, vtName } from '#lib/motion.js';

	let { block }: { block: JobCardsBlock } = $props();
	const firstSentence = (t: string) => t.split(/(?<=\.)\s/)[0];
	const headId = $derived(`${block.id}-h`);
</script>

<section class="jobs-block" id={block.id} aria-labelledby={headId}>
	<SectionHeader
		display
		id={headId}
		title={block.title}
		lede={block.lede}
		link={block.link ?? undefined}
	/>
	<ul class="jobs" role="list">
		{#each block.jobs as job, i (job.key)}
			<li use:reveal={{ index: i }}>
				<article class="job" style:--job="var(--{job.key})">
					<div class="media" style:view-transition-name={vtName('job', job.key)}>
						<PhotoPlaceholder
							tone={job.key}
							icon={jobIcon[job.key]}
							photo={resolvePhoto(job.photo, page.data.libraryPhotos)}
							sizes="(min-width: 640px) 45vw, 100vw"
						/>
						<div class="scrim" aria-hidden="true"></div>
						<h3 class="job-name">
							<span class="job-ic" aria-hidden="true">
								<Icon name={jobIcon[job.key]} size={20} />
							</span>
							{job.name}
						</h3>
					</div>
					<dl class="facts">
						<div>
							<dt>What you do</dt>
							<dd>{firstSentence(job.text)}</dd>
						</div>
						<div>
							<dt>What it asks</dt>
							<dd>{job.time}</dd>
						</div>
					</dl>
					<div class="go">
						<Button href="/try?job={job.key}" iconEnd="arrow-right">{job.cta}</Button>
						<JobEdit jobKey={job.key} />
					</div>
				</article>
			</li>
		{/each}
	</ul>
</section>

<style>
	.jobs-block {
		scroll-margin-top: var(--pub-anchor);
		display: grid;
		gap: var(--pub-stack-2);
	}
	.jobs {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--pub-stack-2) var(--pub-grid-gap);
	}
	.jobs li {
		display: grid;
		min-width: 0;
	}
	.job {
		display: grid;
		align-content: start;
		gap: var(--s-5);
	}
	.media {
		position: relative;
		aspect-ratio: 4 / 5;
		overflow: hidden;
		border-radius: var(--r-xl);
		background: var(--pub-stage);
		isolation: isolate;
		/* The job's name sits bottom left, so the photo's own bottom-left plate stays off. */
		--osd-bl: none;
	}
	.media :global(.photo),
	.media :global(.ph) {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		border-radius: 0;
		transition: transform var(--dur-3) var(--ease-out);
	}
	@media (hover: hover) {
		.job:hover .media :global(.photo) {
			transform: scale(1.03);
		}
	}
	.scrim {
		position: absolute;
		inset: 0;
		background: linear-gradient(
			180deg,
			transparent 45%,
			color-mix(in srgb, var(--pub-stage) 92%, transparent) 100%
		);
	}
	.job-name {
		position: absolute;
		inset: auto var(--s-5) var(--s-5);
		display: flex;
		align-items: center;
		gap: var(--s-3);
		margin: 0;
		font-family: var(--sans);
		font-weight: var(--w-medium);
		font-size: var(--t-2xl);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-tight);
		color: var(--pub-on-stage);
	}
	.job-ic {
		display: inline-grid;
		place-items: center;
		flex: none;
		width: 40px;
		height: 40px;
		border-radius: var(--r-pill);
		background: var(--pub-on-stage);
		color: var(--pub-stage);
	}
	.facts {
		display: grid;
		margin: 0;
	}
	.facts > div {
		display: grid;
		gap: var(--s-1);
		padding-block: var(--s-3);
		border-top: 1px solid var(--pub-rule);
	}
	dt {
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--pub-quiet);
	}
	dd {
		margin: 0;
		font-size: var(--t-md);
		line-height: var(--lh-body);
		letter-spacing: var(--track-head);
		text-wrap: pretty;
		color: var(--pub-ink);
	}
	.go {
		display: flex;
	}

	@media (min-width: 640px) {
		.jobs {
			grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 30rem));
			justify-content: center;
		}
	}
</style>
