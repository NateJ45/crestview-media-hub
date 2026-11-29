<script lang="ts">
	// The jobs as cards (Creative page): each opens "Try a Sunday" with that job picked.
	import { page } from '$app/state';
	import { resolvePhoto } from '#lib/blocks/photos.js';
	import type { JobCardsBlock } from '#lib/blocks/types.js';
	import Icon from '#lib/components/Icon.svelte';
	import PhotoPlaceholder from '#lib/components/PhotoPlaceholder.svelte';
	import { Card, SectionHeader } from '#lib/components/ui/index.js';
	import { jobIcon } from '#lib/content/jobs.js';
	import { reveal, vtName } from '#lib/motion.js';

	let { block }: { block: JobCardsBlock } = $props();
	const firstSentence = (t: string) => t.split(/(?<=\.)\s/)[0];
	const headId = $derived(`${block.id}-h`);
</script>

<section class="jobs-block" id={block.id} aria-labelledby={headId}>
	<SectionHeader id={headId} title={block.title} lede={block.lede} link={block.link ?? undefined} />
	<ul class="jobs" role="list">
		{#each block.jobs as job, i (job.key)}
			<li use:reveal={{ index: i }}>
				<Card href="/try?job={job.key}" pad="flush" job={job.key}>
					<div class="media" style:view-transition-name={vtName('job', job.key)}>
						<PhotoPlaceholder
							tone={job.key}
							icon={jobIcon[job.key]}
							photo={resolvePhoto(job.photo, page.data.libraryPhotos)}
							sizes="(min-width: 1280px) 22vw, (min-width: 640px) 45vw, 100vw"
						/>
					</div>
					<div class="job-body">
						<h3 class="job-name">
							<span
								class="job-ic"
								style:color="var(--{job.key})"
								style:background="var(--{job.key}bg)"
								aria-hidden="true"
							>
								<Icon name={jobIcon[job.key]} size={22} />
							</span>{job.name}
						</h3>
						<p class="job-text">{firstSentence(job.text)}</p>
						<p class="job-meta"><Icon name="clock" size={18} />{job.time}</p>
						<p class="job-go">{job.cta}<Icon name="arrow-right" size={18} /></p>
					</div>
				</Card>
			</li>
		{/each}
	</ul>
</section>

<style>
	/* ---------- Jobs ---------- */
	.jobs-block {
		scroll-margin-top: var(--s-12);
		display: grid;
		gap: var(--s-5);
	}
	.jobs {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--gutter);
	}
	.jobs li {
		display: grid;
	}
	.media {
		aspect-ratio: 3 / 2;
		overflow: hidden;
	}
	.media :global(.photo),
	.media :global(.ph) {
		border-radius: 0;
		transition: transform var(--dur-3) var(--ease-out);
	}
	@media (hover: hover) {
		.jobs :global(a:hover .photo) {
			transform: scale(1.03);
		}
	}
	.job-body {
		display: grid;
		gap: var(--s-3);
		padding: var(--s-5);
	}
	.job-name {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		font-size: var(--t-md);
		font-weight: 700;
		color: var(--ink);
	}
	.job-ic {
		display: inline-grid;
		place-items: center;
		width: 40px;
		height: 40px;
		border-radius: var(--r-sm);
	}
	.job-text {
		line-height: 1.5;
		color: var(--ink2);
	}
	.job-meta {
		display: flex;
		align-items: flex-start;
		gap: var(--s-2);
		font-size: var(--t-base);
		color: var(--ink);
	}
	.job-meta :global(svg) {
		flex: none;
		margin-top: 3px;
		color: var(--ink3);
	}

	@media (min-width: 640px) {
		.jobs {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	@media (min-width: 1280px) {
		.jobs {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}
	.job-go {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		font-weight: 700;
		color: var(--acc);
	}
</style>
