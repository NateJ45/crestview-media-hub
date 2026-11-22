<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import DeskTour from '#lib/components/public/DeskTour.svelte';
	import GuideCard from '#lib/components/public/GuideCard.svelte';
	import JoinPrompt from '#lib/components/public/JoinPrompt.svelte';
	import { Badge, Card, PageHeader, SectionHeader } from '#lib/components/ui/index.js';
	import { jobs, type JobKey } from '#lib/content/hub.js';
	import { jobIcon } from '#lib/content/jobs.js';
	import {
		churchfrontChannel,
		churchfrontCourses,
		guideLength,
		guidesFor,
		startHere
	} from '#lib/content/learn.js';
	import { reveal } from '#lib/motion.js';

	// The job chips filter "Go deeper"; "all" shows every job's next steps.
	let pick = $state<JobKey | 'all'>('all');
	const shown = $derived(pick === 'all' ? jobs : jobs.filter((j) => j.key === pick));
	const general = guidesFor('general');
</script>

<Seo
	title="Learn the jobs"
	description="Free videos and courses for sound, slides, camera and the live stream. Watch one before you try a Sunday."
/>

<div class="page-wrap">
	<PageHeader
		title="Learn the jobs"
		lede="Curious what it's like in the booth? Watch one short video before you decide. Everything here is free, and none of it is homework."
	>
		{#snippet meta()}
			<Badge tone="ok">Free</Badge>
			<Badge>Watch at home, at your own pace</Badge>
		{/snippet}
	</PageHeader>

	<section class="block" aria-labelledby="start-h">
		<SectionHeader
			id="start-h"
			title="Start here"
			lede="One video per job. No account, no sign-up: press play and see."
		/>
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

	<section class="block" id="desk" aria-labelledby="desk-h" use:reveal>
		<SectionHeader
			id="desk-h"
			title="A tour of the desk"
			lede="The three things on the booth table, drawn simply. Tap a number to see what it does."
		/>
		<DeskTour />
	</section>

	<section class="block" aria-labelledby="deep-h" use:reveal>
		<SectionHeader
			id="deep-h"
			title="Go deeper, whenever you like"
			lede="Next steps for each job. Churchfront's courses need a free account, made with just your email."
		/>
		<div class="chips" role="group" aria-label="Show guides for">
			<button
				type="button"
				class="chip tap"
				aria-pressed={pick === 'all'}
				onclick={() => (pick = 'all')}
			>
				All jobs
			</button>
			{#each jobs as job (job.key)}
				<button
					type="button"
					class="chip tap"
					aria-pressed={pick === job.key}
					style:--chipc="var(--{job.key}solid)"
					onclick={() => (pick = job.key)}
				>
					<span class="dot" aria-hidden="true"></span>{job.name}
				</button>
			{/each}
		</div>

		{#each shown as job (job.key)}
			{@const list = guidesFor(job.key).filter((g) => g.level === 'next')}
			<div class="job-block" id="learn-{job.key}">
				<h3 class="job-h">
					<span class="dot big" style:background="var(--{job.key}solid)" aria-hidden="true"
					></span>{job.name}
					<span class="count">{list.length} guides</span>
				</h3>
				<div class="grid-auto">
					{#each list as g, i (g.href)}
						<div use:reveal={{ index: i }} class="cell"><GuideCard guide={g} /></div>
					{/each}
				</div>
			</div>
		{/each}
	</section>

	<section class="block" aria-labelledby="room-h" use:reveal>
		<SectionHeader
			id="room-h"
			title="How the room fits together"
			lede="For anyone who likes to know where the cables go."
		/>
		<div class="grid-auto">
			{#each general as g (g.href)}
				<GuideCard guide={g} />
			{/each}
		</div>
	</section>

	<Card tone="tint">
		<p class="credit">
			Most of these come from <a href={churchfrontChannel} target="_blank" rel="noopener">
				Churchfront on YouTube
			</a>
			and their
			<a href={churchfrontCourses} target="_blank" rel="noopener">free courses for church teams</a>,
			with an X32 desk guide from Plugged-in AV and help pages from Renewed Vision (ProPresenter)
			and Subsplash (our live stream). We link to them; we don't copy them. Every link opens on
			their site.
		</p>
	</Card>

	<div class="foot">
		<JoinPrompt
			title="Seen enough to try it?"
			lede="Videos only go so far. The best way to learn is one Sunday beside someone who knows the job."
		/>
	</div>
</div>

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

	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.chip {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
		padding: 0 var(--s-4);
		border: 1px solid var(--ln2);
		border-radius: var(--r-pill);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
		font-size: var(--t-base);
		font-weight: 600;
		cursor: pointer;
	}
	@media (hover: hover) {
		.chip:hover {
			border-color: var(--ink3);
		}
	}
	.chip[aria-pressed='true'] {
		background: var(--acc);
		border-color: var(--acc);
		color: var(--sf);
	}
	.dot {
		width: 12px;
		height: 12px;
		border-radius: var(--r-pill);
		background: var(--chipc, var(--ink3));
		box-shadow: 0 0 0 2px var(--sf);
	}
	.dot.big {
		width: 14px;
		height: 14px;
		box-shadow: none;
	}
	.job-block {
		display: grid;
		gap: var(--s-4);
		margin-top: var(--s-4);
	}
	.job-h {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		font-size: var(--t-md);
		font-weight: 700;
		color: var(--ink);
	}
	.count {
		font-size: var(--t-sm);
		font-weight: 600;
		color: var(--ink3);
	}
	.cell {
		display: grid;
		height: 100%;
	}
	.credit {
		font-size: var(--t-base);
		line-height: 1.55;
		color: var(--ink2);
	}
	.credit a {
		color: var(--acc);
		font-weight: 600;
	}
	.foot {
		margin-top: var(--s-12);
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
