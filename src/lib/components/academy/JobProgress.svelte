<script lang="ts">
	// "Your jobs" on the Academy home (docs/DESIGN.md "Academy"): one card per job, yours first. Its
	// drawing, its name, what comes next in words, the steps as a row that fills in the job's colour,
	// and ONE main action that says what it does: "Start: step 1 of 5", "Carry on: step 2 of 5",
	// "Practice the desk" once a leader has signed you off. Everything else about the job is a quiet
	// link under it or on its own page. Never "Trained, 0 of 5": a trained job reads "Signed off" with
	// no step row, and a path with nothing ticked says how many steps there are (the zero rule).
	import { Badge, Button, ListRow, SegMeter, Sketch } from '../ui/index.js';
	import Self from './JobProgress.svelte';
	import { plural } from '#lib/format.js';
	import type { AcademyJob } from '#lib/server/academy.js';
	import { JOB_SKETCH } from '#lib/sketches.js';
	import { practiceWords, pathStartHref, trainerForJob } from '#lib/trainers.js';

	let {
		jobs,
		others = [],
		practice = false
	}: {
		jobs: AcademyJob[];
		others?: AcademyJob[];
		/** Offer each job's trainer (only for people who may open them). */
		practice?: boolean;
	} = $props();

	const pathOf = (j: AcademyJob) => `/my/learn/paths?job=${j.job}`;
	const trained = (j: AcademyJob) => j.level === 'Trained';
	const trainerOf = (j: AcademyJob) => (practice ? trainerForJob(j.job) : null);

	/** The one thing to press, in words that say what happens. */
	function main(j: AcademyJob): { label: string; href: string } {
		const t = trainerOf(j);
		if (trained(j) && t) return { label: practiceWords(t, j.job), href: pathStartHref(t, j.job) };
		if (trained(j) || !j.next) return { label: 'See the steps', href: pathOf(j) };
		if (!j.mine) return { label: 'See the steps', href: pathOf(j) };
		return {
			label: `${j.done ? 'Carry on' : 'Start'}: step ${j.at} of ${j.total}`,
			href: pathOf(j)
		};
	}
	const words = (j: AcademyJob) =>
		trained(j)
			? 'A leader has signed you off'
			: !j.mine || !j.next
				? plural(j.total, 'step')
				: j.next;
	/** The steps as a row that fills: once one is done, and until a leader has signed them off. */
	const filling = (j: AcademyJob) => j.mine && !trained(j) && j.done > 0;
	/** On a phone, one line under the name. */
	const row = (j: AcademyJob) =>
		trained(j)
			? 'Signed off'
			: !j.mine
				? undefined
				: j.next
					? `Step ${j.at} of ${j.total}: ${j.next}`
					: `${j.done} of ${j.total} steps`;
</script>

{#snippet meter(j: AcademyJob)}
	<span class="steps">
		<SegMeter value={j.done} max={j.total} label="{j.label} steps" tone={j.tone} hideLabel thin />
	</span>
{/snippet}

<!-- One block, so the card puts no gap between the rows and "Other jobs". -->
<div>
	<!-- A phone: one compact row per job; the drawing and the ways in live on the job's page. -->
	<ul class="ui-list narrow">
		{#each jobs as j (j.job)}
			{#snippet under()}{@render meter(j)}{/snippet}
			<ListRow
				title={j.label}
				sem="job-{j.tone}"
				href={pathOf(j)}
				meta={row(j)}
				metaLines={2}
				status={filling(j) ? under : undefined}
			/>
		{/each}
	</ul>

	<div class="wide">
		<!-- One to six jobs all fill their rows (see the style): no hole. -->
		<ul class="jobs" data-n={Math.min(jobs.length, 6)}>
			{#each jobs as j (j.job)}
				{@const go = main(j)}
				{@const trainer = trainerOf(j)}
				<li>
					<Sketch name={JOB_SKETCH[j.tone]} size={96} />
					<h3><a href={pathOf(j)}>{j.label}</a></h3>
					{#if trained(j)}<Badge tone="ok">Trained</Badge>{/if}
					<p class="next">{words(j)}</p>
					{#if filling(j)}{@render meter(j)}{/if}
					<div class="foot">
						<Button variant="secondary" href={go.href}>
							{go.label}<span class="visually-hidden">, {j.label}</span>
						</Button>
						<p class="links">
							{#if trainer && !trained(j)}
								<a href={pathStartHref(trainer, j.job)}>
									Practice<span class="visually-hidden">, {trainer.title}</span>
								</a>
							{/if}
							{#if j.guideHref}
								<a href={j.guideHref}>Guides<span class="visually-hidden">, {j.label}</span></a>
							{/if}
							{#if j.courses.length === 1}
								<a href="/my/learn/c/{j.courses[0].slug}">{j.courses[0].title}</a>
							{:else if j.courses.length}
								<a href="/my/learn/library?kind=course&job={j.job}">
									{j.courses.length} courses<span class="visually-hidden">, {j.label}</span>
								</a>
							{/if}
						</p>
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
</div>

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
	.wide {
		container-type: inline-size;
	}
	/* The grid answers to its card's width and to how many jobs there are, so every row is full. The
	   hairlines are the 1px gaps showing the line colour behind the cards. */
	.jobs {
		display: grid;
		gap: 1px;
		grid-template-columns: minmax(0, 1fr);
		margin: 0;
		padding: 0;
		list-style: none;
		background: var(--ln);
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
		.jobs[data-n='3'],
		.jobs[data-n='6'] {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	@container (min-width: 60rem) {
		.jobs[data-n='4'] {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}
	li {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--s-2);
		min-width: 0;
		padding: var(--s-5) var(--s-4) var(--s-3);
		background: var(--sf);
		text-align: center;
	}
	li > :global(.sketch) {
		transition: transform var(--dur-2) var(--ease-out);
	}
	@media (hover: hover) and (prefers-reduced-motion: no-preference) {
		li:hover > :global(.sketch) {
			transform: translateY(-3px);
		}
	}
	h3 {
		margin: var(--s-1) 0 0;
		font-size: var(--t-lg);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
	}
	h3 a {
		color: var(--ink);
		text-decoration: none;
	}
	h3 a:hover {
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.next {
		margin: 0;
		max-width: 30ch;
		color: var(--ink2);
		line-height: var(--lh-snug);
		text-wrap: balance;
	}
	.steps {
		display: block;
		width: min(100%, 13rem);
		padding-top: var(--s-1);
	}
	/* The buttons of one row stand on one line, however long the words above them are. */
	.foot {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--s-1);
		margin-top: auto;
		padding-top: var(--s-2);
	}
	.links {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0 var(--s-2);
		margin: 0;
	}
	.links a {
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
	.links a:hover {
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	a:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
		border-radius: var(--r-sm);
	}
</style>
