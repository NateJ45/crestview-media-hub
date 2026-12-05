<script lang="ts">
	// The jobs as cards (Creative page): the home job look. A tall picture with the job's name on
	// a scrim, a quiet fact list, and one button that opens "Try a Sunday" with that job picked.
	// A job with a clip (`job.clip`, a ready library video) plays it over its photo while the
	// card is half on screen, muted and looped, with a Pause button; reduced motion and Save-Data
	// start paused, and with no clip, no script or no ready video the photo simply shows.
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { resolvePhoto } from '#lib/blocks/photos.js';
	import type { JobCardsBlock } from '#lib/blocks/types.js';
	import { pickVideo } from '#lib/blocks/videos.js';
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
	const video = (ref: string | undefined) => pickVideo(ref, page.data.libraryVideos);

	let root = $state<HTMLElement>();
	let held = $state(false);
	let choice = $state<Record<string, boolean>>({});
	const seen: Record<string, boolean> = {};
	const isPaused = (key: string) => choice[key] ?? held;

	function syncClips() {
		root?.querySelectorAll<HTMLVideoElement>('video[data-clip]').forEach((v) => {
			const key = v.dataset.clip ?? '';
			if (seen[key] && !isPaused(key)) v.play().catch(() => {});
			else v.pause();
		});
	}
	function toggle(key: string) {
		choice[key] = !isPaused(key);
		syncClips();
	}
	onMount(() => {
		const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
		held = matchMedia('(prefers-reduced-motion: reduce)').matches || !!nav.connection?.saveData;
		const io = new IntersectionObserver(
			(entries) => {
				for (const e of entries)
					seen[(e.target as HTMLVideoElement).dataset.clip ?? ''] = e.isIntersecting;
				syncClips();
			},
			{ threshold: 0.5 }
		);
		root?.querySelectorAll('video[data-clip]').forEach((v) => io.observe(v));
		return () => io.disconnect();
	});
</script>

<section class="jobs-block" id={block.id} aria-labelledby={headId} bind:this={root}>
	<SectionHeader
		display
		id={headId}
		title={block.title}
		lede={block.lede}
		link={block.link ?? undefined}
	/>
	<ul class="jobs" role="list">
		{#each block.jobs as job, i (job.key)}
			{@const photo = resolvePhoto(job.photo, page.data.libraryPhotos)}
			{@const clip = photo ? video(job.clip) : null}
			<li use:reveal={{ index: i }}>
				<article class="job" style:--job="var(--{job.key})">
					<div class="media" style:view-transition-name={vtName('job', job.key)}>
						<PhotoPlaceholder
							tone={job.key}
							icon={jobIcon[job.key]}
							{photo}
							{clip}
							clipKey={job.key}
							sizes="(min-width: 640px) 45vw, 100vw"
						/>
						<div class="scrim" aria-hidden="true"></div>
						{#if clip}
							<button
								type="button"
								class="pp"
								aria-label={isPaused(job.key)
									? `Play the ${job.name} clip`
									: `Pause the ${job.name} clip`}
								onclick={() => toggle(job.key)}
							>
								<Icon name={isPaused(job.key) ? 'play' : 'pause'} size={18} />
							</button>
						{/if}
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
	/* Bottom right: the job's screen keeps the top corners, the name the bottom left. */
	.pp {
		position: absolute;
		z-index: 2;
		right: var(--s-3);
		bottom: var(--s-3);
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		padding: 0;
		border: 0;
		border-radius: 50%;
		color: var(--white);
		background: color-mix(in srgb, var(--black) 60%, transparent);
		cursor: pointer;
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

	/* The cards fill the column, so their edges sit on the heading's (polish pass, 2026-12-05:
	   at a fixed 30rem two cards floated in the middle, inset from everything above them). A pair
	   is wide, so from 1024px its pictures take a 4:3 frame and both whole cards stay in view. */
	@media (min-width: 640px) {
		.jobs {
			grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
		}
	}
	@media (min-width: 1024px) {
		.jobs:has(> li:nth-child(2):last-child) .media {
			aspect-ratio: 4 / 3;
		}
	}
</style>
