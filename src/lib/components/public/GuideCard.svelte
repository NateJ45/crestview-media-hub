<script lang="ts">
	// One free guide, linked out (never re-hosted). The whole card is the link: a big picture with
	// the length and a play mark over it, then the job as a coloured dot and a word, the title,
	// a line, and what it is (kind, plus an account only when one is needed) in words.
	import Icon from '#lib/components/Icon.svelte';
	import { jobs } from '#lib/content/hub.js';
	import { guideLength, guideNote, guideThumb, type Guide } from '#lib/content/learn.js';

	let {
		guide,
		showJobs = true,
		job
	}: { guide: Guide; showJobs?: boolean; job?: string } = $props();

	const jobName = (k: string) =>
		k === 'general' ? 'Any job' : (jobs.find((j) => j.key === k)?.name ?? k);
	const thumb = $derived(guideThumb(guide.href));
	const primaryJob = $derived(job ?? guide.jobs.find((j) => j !== 'general') ?? 'general');
	const isVideo = $derived(guide.kind === 'Video');
	const length = $derived(guideLength(guide.minutes));
</script>

<a
	class="gc"
	href={guide.href}
	target="_blank"
	rel="noopener noreferrer"
	style:--dot={primaryJob === 'general' ? 'var(--pub-quiet)' : `var(--${primaryJob})`}
>
	<span class="thumb" aria-hidden="true">
		{#if thumb}
			<img src={thumb} alt="" loading="lazy" decoding="async" width="480" height="300" />
		{/if}
		<span class="shade"></span>
		{#if isVideo || thumb}
			<span class="play"><Icon name="play" size={22} /></span>
		{/if}
		{#if length}<span class="len">{length}</span>{/if}
	</span>
	{#if showJobs}
		<span class="job"><span class="dot" aria-hidden="true"></span>{jobName(primaryJob)}</span>
	{/if}
	<h3 class="title pub-title">
		{guide.title}<span class="visually-hidden"> (opens {guide.source} in a new tab)</span>
	</h3>
	<p class="blurb">{guide.blurb}</p>
	<p class="meta">
		<!-- The length is on the picture (hidden from screen readers), so it is said here only to them. -->
		<span>
			{guideNote(guide)}{#if length}<span class="visually-hidden"> · {length}</span>{/if}
		</span>
		<span class="out" aria-hidden="true"><Icon name="external" size={18} /></span>
	</p>
</a>

<style>
	.gc {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		min-width: 0;
		color: var(--pub-ink);
		text-decoration: none;
	}
	.gc:focus-visible {
		outline: 3px solid var(--focus, var(--acc));
		outline-offset: 4px;
		border-radius: var(--r-xl);
	}
	.thumb {
		position: relative;
		display: block;
		aspect-ratio: 16 / 10;
		overflow: hidden;
		border-radius: var(--r-xl);
		background: var(--pub-stage);
		margin-bottom: var(--s-2);
		isolation: isolate;
	}
	.thumb img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		transition: transform var(--dur-3) var(--ease-out);
	}
	.shade {
		position: absolute;
		inset: 0;
		background: linear-gradient(
			180deg,
			transparent 55%,
			color-mix(in srgb, var(--pub-stage) 70%, transparent) 100%
		);
	}
	.play {
		position: absolute;
		left: var(--s-4);
		bottom: var(--s-4);
		display: grid;
		place-items: center;
		width: 48px;
		height: 48px;
		border-radius: var(--r-pill);
		background: var(--pub-on-stage);
		color: var(--pub-stage);
		transition: transform var(--dur-2) var(--ease-spring);
	}
	.len {
		position: absolute;
		right: var(--s-4);
		bottom: var(--s-4);
		padding: var(--s-1) var(--s-2h);
		border-radius: var(--r-pill);
		background: color-mix(in srgb, var(--pub-stage) 82%, transparent);
		color: var(--pub-on-stage);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		font-variant-numeric: tabular-nums;
	}
	.job {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--pub-quiet);
	}
	.dot {
		width: 10px;
		height: 10px;
		border-radius: var(--r-pill);
		background: var(--dot);
	}
	.title {
		margin: 0;
		color: var(--pub-ink);
	}
	.blurb {
		margin: 0;
		font-size: var(--t-base);
		line-height: var(--lh-body);
		letter-spacing: var(--track-head);
		text-wrap: pretty;
		color: var(--pub-quiet);
	}
	.meta {
		margin: auto 0 0;
		padding-top: var(--s-2);
		display: flex;
		align-items: center;
		gap: var(--s-2);
		font-size: var(--t-sm);
		color: var(--pub-quiet);
	}
	.out {
		margin-left: auto;
		display: inline-flex;
		transition: transform var(--dur-2) var(--ease-out);
	}
	@media (hover: hover) {
		.gc:hover .thumb img {
			transform: scale(1.04);
		}
		.gc:hover .play {
			transform: scale(1.08);
		}
		.gc:hover .out {
			transform: translate(4px, -4px);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.thumb img,
		.play,
		.out {
			transition: none;
		}
		.gc:hover .thumb img,
		.gc:hover .play,
		.gc:hover .out {
			transform: none;
		}
	}
</style>
