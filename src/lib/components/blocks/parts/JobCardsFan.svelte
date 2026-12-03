<script lang="ts">
	// The AV jobs on home as plain, readable cards (polished 2026-11-29: the old fan overlapped
	// its cards and cut their words off). The figures (4 jobs, 0 experience, 1 Sunday) have
	// their own row above. Each job is a card with its photo, its colour bar, ALL of its words
	// and the time it asks; the card opens a quick look with the rest. No tilt, no GSAP: the
	// section fades in with the page's own reveal.
	import { page } from '$app/state';
	import { DEFAULT_PANELS } from '#lib/blocks/fan.js';
	import { resolvePhoto } from '#lib/blocks/photos.js';
	import type { JobCardsBlock, JobItem } from '#lib/blocks/types.js';
	import Icon from '#lib/components/Icon.svelte';
	import PhotoPlaceholder from '#lib/components/PhotoPlaceholder.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import SectionHeader from '#lib/components/ui/SectionHeader.svelte';
	import Sheet from '#lib/components/ui/Sheet.svelte';
	import { jobIcon } from '#lib/content/jobs.js';

	let { block }: { block: JobCardsBlock } = $props();
	const headId = $derived(`${block.id}-h`);
	const panels = $derived(block.panels ?? DEFAULT_PANELS);

	let lookOpen = $state(false);
	let look = $state<JobItem>();
	function openLook(job: JobItem) {
		look = job;
		lookOpen = true;
	}
</script>

<section class="jobs-block" id={block.id} aria-labelledby={headId}>
	<SectionHeader
		display
		id={headId}
		title={block.title}
		lede={block.lede}
		link={block.link ?? undefined}
	/>

	{#if panels.length}
		<ul class="figures" role="list" aria-label="At a glance">
			{#each panels as p (p.text)}
				<li>
					<span class="big">{p.big}</span>
					<span class="say">{p.text}</span>
				</li>
			{/each}
		</ul>
	{/if}

	<ul class="cards" role="list" aria-label="The AV jobs and what they ask">
		{#each block.jobs as job (job.key)}
			<li>
				<button type="button" class="card" aria-haspopup="dialog" onclick={() => openLook(job)}>
					<span class="shot">
						<PhotoPlaceholder
							tone={job.key}
							icon={jobIcon[job.key]}
							photo={resolvePhoto(job.photo, page.data.libraryPhotos)}
							sizes="(min-width: 1024px) 24vw, (min-width: 640px) 46vw, 92vw"
						/>
					</span>
					<span class="bar" style:background="var(--{job.key})"></span>
					<span class="cap">
						<span class="nm">{job.name}</span>
						<span class="ln">{job.text}</span>
						<span class="tm"><Icon name="clock" size={16} />{job.time}</span>
						<span class="more">What it involves<Icon name="arrow-right" size={16} /></span>
					</span>
				</button>
			</li>
		{/each}
	</ul>

	<div data-no-reveal>
		<Sheet bind:open={lookOpen} title={look?.name ?? ''}>
			{#if look}
				<div class="look">
					<p>{look.text}</p>
					<p><strong>On a Sunday.</strong> {look.when}</p>
					<p><strong>To start.</strong> {look.need}</p>
					<p class="time"><Icon name="clock" size={18} />{look.time}</p>
				</div>
			{/if}
			{#snippet footer()}
				{#if look}
					<Button href="/try?job={look.key}" iconEnd="arrow-right">Try {look.name}</Button>
					<Button href="/learn" variant="quiet">Watch a video first</Button>
				{/if}
			{/snippet}
		</Sheet>
	</div>
</section>

<style>
	.jobs-block {
		scroll-margin-top: var(--pub-anchor);
		display: grid;
		gap: var(--pub-stack-2);
	}
	/* ---------- The figures: their own row ---------- */
	.figures {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--s-3);
	}
	.figures li {
		display: grid;
		align-content: start;
		gap: var(--s-1);
		padding: var(--s-4);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: 0 0 0 1px var(--ln); /* raw-ok: ring or edge in a per-element colour or width; no ring token takes a colour (reported for wave 2) */
	}
	.big {
		font-family: var(--serif);
		font-weight: var(--w-semi);
		font-size: var(--pub-display-2);
		line-height: var(--lh-none);
		letter-spacing: var(--track-tight);
		color: var(--acc);
	}
	.say {
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		line-height: var(--lh-snug);
		color: var(--ink2);
	}
	@media (min-width: 640px) {
		.figures li {
			padding: var(--s-5);
		}
		.say {
			font-size: var(--t-base);
		}
	}

	/* ---------- The jobs: one column, two from 640px, four from 1024px ---------- */
	.cards {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-4);
	}
	.cards li {
		display: flex;
		min-width: 0;
	}
	.card {
		display: flex;
		flex-direction: column;
		width: 100%;
		margin: 0;
		padding: 0;
		border: 0;
		border-radius: var(--r-xl);
		overflow: hidden;
		text-align: left;
		font: inherit;
		color: var(--ink);
		background: var(--sf);
		box-shadow: /* raw-ok: ring or edge in a per-element colour or width; no ring token takes a colour (reported for wave 2) */
			0 0 0 1px var(--ln),
			var(--e-1, none);
		cursor: pointer;
		transition:
			box-shadow var(--dur-2) var(--ease-out),
			transform var(--dur-2) var(--ease-out);
	}
	.card:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 3px;
	}
	.shot {
		display: block;
		flex: none;
		aspect-ratio: 4 / 3;
		overflow: hidden;
	}
	.shot :global(.photo),
	.shot :global(.ph) {
		border-radius: 0;
		height: 100%;
		width: 100%;
	}
	.bar {
		flex: none;
		display: block;
		height: 6px;
	}
	.cap {
		flex: 1;
		display: grid;
		align-content: start;
		gap: var(--s-2);
		padding: var(--s-4) var(--s-4) var(--s-5);
	}
	.nm {
		font-family: var(--serif);
		font-size: var(--t-lg);
		font-weight: var(--w-semi);
		line-height: var(--lh-tight);
	}
	.ln {
		color: var(--ink2);
		line-height: var(--lh-body);
	}
	.tm {
		display: flex;
		align-items: flex-start;
		gap: var(--s-2);
		font-size: var(--t-sm);
		line-height: var(--lh-body);
		color: var(--ink2);
	}
	.tm :global(svg) {
		flex: none;
		margin-top: var(--s-h);
		color: var(--ink3);
	}
	.more {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		margin-top: var(--s-1);
		font-weight: var(--w-bold);
		color: var(--acc);
	}
	@media (hover: hover) {
		.card:hover {
			transform: translateY(-3px);
			box-shadow: /* raw-ok: ring or edge in a per-element colour or width; no ring token takes a colour (reported for wave 2) */
				0 0 0 1px var(--ln),
				var(--e-3);
		}
	}
	@media (min-width: 640px) {
		.cards {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	@media (min-width: 1024px) {
		.cards {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.card:hover {
			transform: none;
		}
	}

	.look {
		display: grid;
		gap: var(--s-3);
		line-height: var(--lh-body);
	}
	.look p {
		margin: 0;
	}
	.time {
		display: flex;
		align-items: flex-start;
		gap: var(--s-2);
	}
	.time :global(svg) {
		flex: none;
		margin-top: var(--s-h);
		color: var(--ink3);
	}
</style>
