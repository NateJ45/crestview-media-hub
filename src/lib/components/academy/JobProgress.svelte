<script lang="ts">
	// Progress job by job, yours first: the job's name and level, how far along its path you
	// are, and the ways into that job. The whole cell is the link to the job's path (the name's
	// link stretches over it); Guides and Course are small links above it. A job you have not
	// started is just its name.
	import { AutoGrid, Badge, IconTile, SegMeter } from '../ui/index.js';
	import Self from './JobProgress.svelte';
	import type { AcademyJob } from '#lib/server/academy.js';

	let { jobs, others = [] }: { jobs: AcademyJob[]; others?: AcademyJob[] } = $props();

	const levelTone = (l: string) => (l === 'Trained' ? 'ok' : l === 'Training' ? 'info' : 'neutral');
	const levelWords = (j: AcademyJob) =>
		j.level === 'Trained' ? 'Trained' : j.level === 'Training' ? 'Learning' : '';
</script>

<div class="pad">
	<AutoGrid as="ul" min={jobs.length === 4 ? '22rem' : '15rem'} gap="var(--s-3)">
		{#each jobs as j (j.job)}
			<li style:--stripe="var(--{j.tone}solid)">
				<div class="cell">
					<div class="head">
						<IconTile sem="job-{j.tone}" />
						<h3>
							<a class="whole" href="/my/learn/paths?job={j.job}">{j.label}</a>
						</h3>
						{#if levelWords(j)}<Badge tone={levelTone(j.level)}>{levelWords(j)}</Badge>{/if}
					</div>
					{#if j.mine}
						<div class="prog">
							<SegMeter
								value={j.done}
								max={j.total}
								label="Path steps"
								tone={j.tone}
								hideLabel
								thin
							/>
							<span class="words" aria-hidden="true">{j.done} of {j.total} steps</span>
						</div>
					{/if}
					{#if j.guideHref || j.courses.length}
						<p class="links">
							{#if j.guideHref}
								<a href={j.guideHref}>Guides<span class="visually-hidden">, {j.label}</span></a>
							{/if}
							{#each j.courses as c (c.slug)}
								<a href="/my/learn/c/{c.slug}">
									{c.passed ? 'Course passed' : 'Course'}<span class="visually-hidden">
										, {c.title}
									</span>
								</a>
							{/each}
						</p>
					{/if}
				</div>
			</li>
		{/each}
	</AutoGrid>
</div>

{#if others.length}
	<details class="others">
		<summary>Other jobs, {others.length}</summary>
		<Self jobs={others} />
	</details>
{/if}

<style>
	.others {
		border-top: 1px solid var(--ln);
	}
	.others summary {
		display: flex;
		align-items: center;
		min-height: var(--btn-h);
		padding: 0 var(--card-pad);
		color: var(--acc);
		font-weight: 600;
		cursor: pointer;
	}
	.others summary:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	.pad {
		padding: var(--card-pad);
	}
	li {
		display: flex;
		min-width: 0;
	}
	.cell {
		position: relative;
		display: flex;
		flex-direction: column;
		flex: 1;
		gap: var(--s-2);
		min-width: 0;
		padding: var(--s-4);
		border-radius: var(--r-md);
		background: var(--sf);
		box-shadow:
			inset 0 0 0 1px var(--ln),
			inset 4px 0 0 var(--stripe);
		transition: background var(--dur-1) var(--ease-out);
	}
	.cell:hover,
	.cell:has(.whole:focus-visible) {
		background: var(--accbg);
	}
	.head {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-width: 0;
	}
	h3 {
		flex: 1;
		min-width: 0;
		margin: 0;
		font-size: var(--t-base);
		font-weight: 700;
	}
	.whole {
		color: var(--ink);
		text-decoration: none;
	}
	.whole::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
	}
	.whole:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
		border-radius: var(--r-md);
	}
	.prog {
		display: flex;
		align-items: center;
		gap: var(--s-3);
	}
	.prog :global(.sm) {
		flex: 1;
		min-width: 0;
	}
	.words {
		flex: none;
		color: var(--ink2);
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
	}
	.links {
		position: relative;
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--s-4);
		margin: 0;
	}
	a:not(.whole) {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		font-size: var(--t-sm);
		font-weight: 600;
		color: var(--acc);
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	a:not(.whole):focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
</style>
