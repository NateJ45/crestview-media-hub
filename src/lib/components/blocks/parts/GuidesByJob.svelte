<script lang="ts">
	// Learn: the next-step guides for each job; the job chips filter them.
	import type { GuidesBlock } from '#lib/blocks/types.js';
	import GuideCard from '#lib/components/public/GuideCard.svelte';
	import SectionHeader from '#lib/components/ui/SectionHeader.svelte';
	import { jobsByTeam, type JobKey } from '#lib/content/hub.js';
	import { guidesFor } from '#lib/content/learn.js';
	import { reveal } from '#lib/motion.js';
	import { page } from '$app/state';
	import EditThis from '#lib/components/content/EditThis.svelte';
	import { editLinkFor } from '#lib/content-registry.js';
	import { linksOf } from '#lib/training-links-page.js';

	let { block }: { block: GuidesBlock } = $props();
	const headId = $derived(`${block.id}-h`);
	// The public guides still cover the AV team; the Creative team comes with its own pages.
	const avJobs = jobsByTeam('av');
	let pick = $state<JobKey | 'all'>('all');
	const shown = $derived(pick === 'all' ? avJobs : avJobs.filter((j) => j.key === pick));
	const linksEdit = $derived(editLinkFor('links', page.data.myRoles));
</script>

<section class="block" aria-labelledby={headId} use:reveal>
	<SectionHeader
		display
		id={headId}
		title={block.title}
		lede={block.lede}
		link={block.link ?? undefined}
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
		{#each avJobs as job (job.key)}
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
		{@const list = guidesFor(job.key, linksOf(page.data).guides).filter((g) => g.level === 'next')}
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
	{#if linksEdit}
		<p><EditThis href={linksEdit} label="Edit these links" /></p>
	{/if}
</section>

<style>
	.block {
		display: grid;
		gap: var(--pub-stack-2);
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
		font-weight: var(--w-semi);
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
		box-shadow: 0 0 0 2px var(--sf); /* raw-ok: ring or edge in a per-element colour or width; no ring token takes a colour (reported for wave 2) */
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
		font-weight: var(--w-medium);
		letter-spacing: var(--track-tight);
		color: var(--ink);
	}
	.count {
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ink3);
	}
	.cell {
		display: grid;
		height: 100%;
	}
</style>
