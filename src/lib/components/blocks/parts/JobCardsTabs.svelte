<script lang="ts">
	// The jobs page: a sticky jump bar, then one big section per job, picture and words
	// side by side, flipping sides down the page. A link like /jobs#tab-stream (from a home
	// card) scrolls to that job. The jump bar follows the job in view, and the guides below
	// are the ones for that job.
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { resolvePhoto } from '#lib/blocks/photos.js';
	import { fillTokens } from '#lib/blocks/tokens.js';
	import type { JobCardsBlock } from '#lib/blocks/types.js';
	import Icon from '#lib/components/Icon.svelte';
	import JobEdit from './JobEdit.svelte';
	import PhotoPlaceholder from '#lib/components/PhotoPlaceholder.svelte';
	import GuideCard from '#lib/components/public/GuideCard.svelte';
	import { clipReveal } from '#lib/components/public/page-motion.js';
	import Button from '#lib/components/ui/Button.svelte';
	import SectionHeader from '#lib/components/ui/SectionHeader.svelte';
	import { tryHref } from '#lib/content/involved.js';
	import { jobIcon, tabFromHash } from '#lib/content/jobs.js';
	import { guidesFor } from '#lib/content/learn.js';
	import { linksOf } from '#lib/training-links-page.js';
	import { jobs as allJobs, teamNames, type TeamKey } from '#lib/content/hub.js';

	let { block }: { block: JobCardsBlock } = $props();
	const jobDetails = $derived(block.jobs);
	let current = $state(0);
	const job = $derived(jobDetails[current] ?? jobDetails[0]);
	const learn = $derived(job ? guidesFor(job.key, linksOf(page.data).guides).slice(0, 3) : []);
	const headId = $derived(`${block.id}-h`);
	const num = (i: number) => String(i + 1).padStart(2, '0');
	// A team heading shows above its first job when the page holds more than one team.
	const teamOf = (key: string): TeamKey => allJobs.find((j) => j.key === key)?.team ?? 'av';
	const teams = $derived(new Set(jobDetails.map((j) => teamOf(j.key))));
	const heads = (i: number) =>
		teams.size > 1 && (i === 0 || teamOf(jobDetails[i - 1].key) !== teamOf(jobDetails[i].key));
	// The free lessons for the creative jobs live on /learn (links only), so no cards here.
	const learnLink = $derived(
		learn.length || !job
			? (block.link ?? undefined)
			: { label: 'Photo and video lessons', href: '/learn#creative' }
	);

	onMount(() => {
		const keys = jobDetails.map((j) => j.key);
		const fromHash = tabFromHash(location.hash, keys);
		if (fromHash !== null) current = fromHash;
		// The job whose section crosses the middle of the screen is the current one.
		const io = new IntersectionObserver(
			(entries) => {
				for (const e of entries) {
					if (!e.isIntersecting) continue;
					const i = keys.indexOf(e.target.id.replace(/^tab-/, '') as (typeof keys)[number]);
					if (i >= 0) current = i;
				}
			},
			{ rootMargin: '-45% 0px -50% 0px' }
		);
		for (const k of keys) {
			const el = document.getElementById(`tab-${k}`);
			if (el) io.observe(el);
		}
		return () => io.disconnect();
	});
</script>

<nav
	class="jump"
	aria-label="Jump to a job"
	style:--n={jobDetails.length}
	data-many={jobDetails.length > 4}
>
	{#each jobDetails as j, i (j.key)}
		<a
			href="#tab-{j.key}"
			class="jump-link"
			class:on={i === current}
			aria-current={i === current ? 'true' : undefined}
			style:--dot="var(--{j.key}solid)"
		>
			<span class="dot" aria-hidden="true"></span>{j.name}
		</a>
	{/each}
</nav>

<div class="jobs">
	{#each jobDetails as j, i (j.key)}
		{#if heads(i)}
			<h2 class="team" id="team-{teamOf(j.key)}">{teamNames[teamOf(j.key)]}</h2>
		{/if}
		<section
			id="tab-{j.key}"
			class="job"
			class:flip={i % 2 === 1}
			aria-labelledby="job-{j.key}-h"
			style:--c="var(--{j.key}solid)"
			style:--ct="var(--{j.key})"
			style:--cbg="var(--{j.key}bg)"
		>
			<div class="media" use:clipReveal>
				<PhotoPlaceholder
					icon={jobIcon[j.key]}
					tone={j.key}
					photo={resolvePhoto(j.photo, page.data.libraryPhotos)}
					sizes="(min-width: 1024px) 50vw, 100vw"
				/>
			</div>
			<div class="body">
				<span class="bar" aria-hidden="true"></span>
				<p class="num" aria-hidden="true">{num(i)}</p>
				<h2 id="job-{j.key}-h" class="name">{j.name}</h2>
				<p class="text">{j.text}</p>
				<dl>
					<div>
						<dt><Icon name="clock" size={20} />Time it asks</dt>
						<dd>{j.time}{block.timeNote ? `. ${block.timeNote}` : ''}</dd>
					</div>
					<div>
						<dt><Icon name="calendar" size={20} />On a Sunday</dt>
						<dd>{j.when}</dd>
					</div>
					<div>
						<dt><Icon name="heart" size={20} />What you need to know</dt>
						<dd>{j.need}</dd>
					</div>
				</dl>
				<div class="act">
					<Button href="{tryHref}?job={j.key}" size="lg" iconEnd="arrow-right">{j.cta}</Button>
					<JobEdit jobKey={j.key} />
				</div>
			</div>
		</section>
	{/each}
</div>

{#if job}
	<section class="learn" aria-labelledby={headId}>
		{#key job.key}
			<SectionHeader
				display
				id={headId}
				title={fillTokens(block.title, { job: job.name })}
				lede={block.lede}
				link={learnLink}
			/>
		{/key}
		{#if learn.length}
			<div class="grid-auto">
				{#each learn as g (g.href)}
					<GuideCard guide={g} showJobs={false} />
				{/each}
			</div>
		{/if}
	</section>
{/if}

<style>
	.jump {
		position: sticky;
		top: var(--sticky-top);
		z-index: var(--z-sticky);
		display: grid;
		grid-template-columns: repeat(var(--n, 4), minmax(0, 1fr));
		gap: var(--s-1);
		padding: var(--s-1);
		margin-bottom: calc(
			clamp(var(--s-12), 8vw, 7rem) * -0.55
		); /* raw-ok: offset or padding tied to this element's own geometry, no space step */
		border-radius: var(--r-pill);
		background: color-mix(in srgb, var(--sf) 95%, transparent);
		-webkit-backdrop-filter: blur(14px);
		backdrop-filter: blur(14px);
		box-shadow: var(--e-2), var(--ring);
	}
	/* Six jobs do not fit one row on a phone or tablet: three by two. */
	.jump[data-many='true'] {
		grid-template-columns: repeat(3, minmax(0, 1fr));
		border-radius: var(--r-lg);
	}
	.jump-link {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--s-2);
		min-height: var(--tap);
		padding: 0 var(--s-2);
		border-radius: var(--r-pill);
		color: var(--ink2);
		font-weight: var(--w-bold);
		text-decoration: none;
		transition:
			background-color var(--dur-2) var(--press),
			color var(--dur-1) var(--press),
			transform var(--dur-1) var(--press);
	}
	.jump-link:active {
		transform: scale(0.97);
	}
	.jump-link.on {
		background: var(--acc);
		color: var(--sf);
	}
	@media (hover: hover) {
		.jump-link:not(.on):hover {
			background: var(--sf2);
			color: var(--ink);
		}
	}
	.dot {
		display: none;
		width: 12px;
		height: 12px;
		border-radius: var(--r-pill);
		background: var(--dot);
		box-shadow: 0 0 0 2px var(--sf); /* raw-ok: ring or edge in a per-element colour or width; no ring token takes a colour (reported for wave 2) */
		flex: none;
	}
	@media (max-width: 479.98px) {
		.jump-link {
			padding: 0 var(--s-h);
			font-size: var(--t-sm);
		}
	}
	@media (min-width: 480px) {
		.dot {
			display: block;
		}
	}

	.jobs {
		display: grid;
		gap: clamp(
			var(--s-12),
			9vw,
			8rem
		); /* raw-ok: offset or padding tied to this element's own geometry, no space step */
	}
	.team {
		margin: 0;
		padding-top: var(--s-5);
		border-top: 1px solid var(--ln);
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
		color: var(--ink2);
		scroll-margin-top: calc(var(--sticky-top) + 72px);
	}
	.team + .job {
		margin-top: calc(
			clamp(var(--s-12), 9vw, 8rem) * -0.5
		); /* raw-ok: offset or padding tied to this element's own geometry, no space step */
	}
	.job {
		display: grid;
		gap: var(--s-6);
		scroll-margin-top: calc(var(--sticky-top) + 72px);
	}
	.media {
		aspect-ratio: 4 / 3;
		overflow: hidden;
		border-radius: var(--r-xl);
		background: var(--cbg);
	}
	.media :global(.photo),
	.media :global(.ph) {
		border-radius: 0;
	}
	.body {
		display: grid;
		gap: var(--s-4);
		align-content: center;
		justify-items: start;
		min-width: 0;
	}
	.bar {
		width: 72px;
		height: 8px;
		border-radius: var(--r-pill);
		background: var(--c);
	}
	.num {
		font-family: var(--serif);
		font-size: var(--t-xl);
		font-weight: var(--w-semi);
		line-height: var(--lh-none);
		color: var(--ct);
	}
	.name {
		font-family: var(--serif);
		font-weight: var(--w-semi);
		font-size: var(--pub-display-1);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-tight);
		overflow-wrap: break-word;
	}
	.text {
		max-width: 36rem;
		font-size: var(--pub-lede);
		line-height: var(--lh-body);
		color: var(--ink);
	}
	dl {
		display: grid;
		gap: var(--s-4);
		width: 100%;
		max-width: 36rem;
		margin: 0;
		padding: var(--s-4) 0;
		border-top: 1px solid var(--ln);
		border-bottom: 1px solid var(--ln);
	}
	dt {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		font-weight: var(--w-bold);
		color: var(--ink);
	}
	dt :global(svg) {
		color: var(--ct);
	}
	dd {
		margin: var(--s-1) 0 0 28px; /* raw-ok: offset or padding tied to this element's own geometry, no space step */
		line-height: var(--lh-body);
		color: var(--ink2);
	}
	.learn {
		display: grid;
		gap: var(--s-6);
	}

	@media (min-width: 1024px) {
		.jump[data-many='true'] {
			grid-template-columns: repeat(var(--n), minmax(0, 1fr));
			border-radius: var(--r-pill);
		}
		.job {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
			gap: var(--s-12);
			align-items: center;
		}
		.media {
			aspect-ratio: 4 / 5;
		}
		.flip .media {
			order: 2;
		}
	}
</style>
