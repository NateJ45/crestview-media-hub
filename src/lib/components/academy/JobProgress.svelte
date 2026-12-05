<script lang="ts">
	// Progress job by job, yours first: the job's name and level, how far along its path you
	// are, and the ways into that job. The whole cell is the link to the job's path (the name's
	// link stretches over it); Guides and Course are small links above it. A job you have not
	// started is just its name. Never "Trained, 0 of 5": a Trained job reads "Signed off" with no
	// step bar, and a path with nothing ticked reads "Not started, 5 to go" (the zero rule).
	import { Badge, IconTile, ListRow, SegMeter } from '../ui/index.js';
	import Self from './JobProgress.svelte';
	import type { AcademyJob } from '#lib/server/academy.js';
	import { trainerForJob } from '#lib/trainers.js';
	import { isZero, zeroWords } from '../ui/zero.js';

	let {
		jobs,
		others = [],
		practice = false
	}: {
		jobs: AcademyJob[];
		others?: AcademyJob[];
		/** Show each job's "Practice" link to its trainer (only for people who may open them). */
		practice?: boolean;
	} = $props();
	const trainerOf = (j: AcademyJob) => (practice ? trainerForJob(j.job) : null);

	const levelTone = (l: string) => (l === 'Trained' ? 'ok' : l === 'Training' ? 'info' : 'neutral');
	const levelWords = (j: AcademyJob) =>
		j.level === 'Trained' ? 'Trained' : j.level === 'Training' ? 'Learning' : '';
</script>

<!-- A phone: one compact row per job; the Practice, Guides and Course links live on the job's page. -->
<ul class="ui-list narrow">
	{#each jobs as j (j.job)}
		<ListRow
			title={j.label}
			sem="job-{j.tone}"
			href="/my/learn/paths?job={j.job}"
			meta={!j.mine
				? undefined
				: j.level === 'Trained'
					? 'Signed off'
					: isZero(j.done, j.total)
						? zeroWords(j.total, 'steps')
						: `${j.done} of ${j.total} steps`}
		/>
	{/each}
</ul>

<div class="pad wide">
	<!-- One to six jobs all fill their rows (see the style): no hole. -->
	<ul class="jobs" data-n={Math.min(jobs.length, 6)}>
		{#each jobs as j (j.job)}
			<li style:--stripe="var(--{j.tone}solid)">
				<div class="cell">
					<div class="head">
						<IconTile sem="job-{j.tone}" />
						<h3>
							<a class="whole" href="/my/learn/paths?job={j.job}">{j.label}</a>
						</h3>
					</div>
					{#if j.mine && j.level === 'Trained'}
						<!-- The Training tab says Trained: the path is done with, so no step bar to contradict it. -->
						<p class="words state"><Badge tone="ok">Trained</Badge> Signed off</p>
					{:else if j.mine && isZero(j.done, j.total)}
						<!-- Nothing ticked yet: words, not an empty meter. -->
						<p class="words state">
							{#if levelWords(j)}<Badge tone={levelTone(j.level)}>{levelWords(j)}</Badge>{/if}
							{zeroWords(j.total, 'steps')}
						</p>
					{:else if j.mine}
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
					{#if j.guideHref || j.courses.length || trainerOf(j)}
						{@const trainer = trainerOf(j)}
						<p class="links">
							{#if trainer}
								<a href={trainer.href}>
									Practice<span class="visually-hidden">, {trainer.title}</span>
								</a>
							{/if}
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
	</ul>
</div>

{#if others.length}
	<details class="others">
		<summary>Other jobs, {others.length}</summary>
		<Self jobs={others} {practice} />
	</details>
{/if}

<style>
	@media (max-width: 639.98px) {
		.wide {
			display: none;
		}
	}
	@media (min-width: 640px) {
		.narrow {
			display: none;
		}
	}
	.others {
		border-top: 1px solid var(--ln);
	}
	.others summary {
		display: flex;
		align-items: center;
		min-height: var(--btn-h);
		padding: 0 var(--card-pad);
		color: var(--acc);
		font-weight: var(--w-semi);
		cursor: pointer;
	}
	.others summary:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	.pad {
		padding: var(--card-pad);
		container-type: inline-size;
	}
	/* The grid answers to its card's width: full rows, then two across, then three across, and an
	   odd last cell spans the row, so any count of jobs tiles with no hole. */
	.jobs {
		display: grid;
		gap: var(--s-3);
		grid-template-columns: minmax(0, 1fr);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	@container (min-width: 30rem) {
		.jobs[data-n='2'],
		.jobs[data-n='4'],
		.jobs[data-n='5'],
		.jobs[data-n='6'] {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.jobs[data-n='5'] li:last-child {
			grid-column: 1 / -1;
		}
	}
	@container (min-width: 40rem) {
		.jobs[data-n='3'] {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	@container (min-width: 56rem) {
		.jobs[data-n='6'] {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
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
		gap: var(--s-3);
		min-width: 0;
		padding: var(--s-4) var(--s-4) var(--s-2);
		border-radius: var(--r-sm);
		background: var(--sf);
		box-shadow:
			var(--ring),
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
		font-weight: var(--w-bold);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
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
		border-radius: var(--r-sm);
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
	.state {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-2);
		margin: 0;
	}
	/* The ways into the job: a foot under a hairline, each a quiet word with its own target. */
	.links {
		position: relative;
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--s-1);
		margin: auto calc(var(--s-2) * -1) 0;
		padding-top: var(--s-1);
		border-top: 1px solid var(--ln);
	}
	a:not(.whole) {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		padding: 0 var(--s-2);
		border-radius: var(--r-sm);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--acc);
		text-decoration: none;
	}
	a:not(.whole):hover {
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	a:not(.whole):focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
</style>
