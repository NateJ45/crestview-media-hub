<script lang="ts">
	// Progress job by job, yours first: the job's name and level, how far along its path you
	// are, and the ways into that job (path, guides, course). A job you have not started is just
	// its name and links.
	import { Badge, ProgressBar } from '../ui/index.js';
	import Self from './JobProgress.svelte';
	import type { AcademyJob } from '#lib/server/academy.js';

	let { jobs, others = [] }: { jobs: AcademyJob[]; others?: AcademyJob[] } = $props();

	const levelTone = (l: string) => (l === 'Trained' ? 'ok' : l === 'Training' ? 'info' : 'neutral');
	const levelWords = (j: AcademyJob) =>
		j.level === 'Trained' ? 'Trained' : j.level === 'Training' ? 'Learning' : '';
</script>

<ul class="jobs" role="list">
	{#each jobs as j (j.job)}
		<li style:--stripe="var(--{j.tone}solid)">
			<div class="head">
				<h3>{j.label}</h3>
				{#if levelWords(j)}<Badge tone={levelTone(j.level)}>{levelWords(j)}</Badge>{/if}
			</div>
			{#if j.mine}
				<ProgressBar value={j.done} max={j.total} label="Path steps" tone={j.tone} />
			{/if}
			<p class="links">
				<a href="/my/learn/paths?job={j.job}">
					Job path<span class="visually-hidden">, {j.label}</span>
				</a>
				{#if j.guideHref}
					<a href={j.guideHref}>Guides<span class="visually-hidden">, {j.label}</span></a>
				{/if}
				{#each j.courses as c (c.slug)}
					<a href="/my/learn/c/{c.slug}">
						{c.passed ? 'Course passed' : 'Course'}<span class="visually-hidden">, {c.title}</span>
					</a>
				{/each}
			</p>
		</li>
	{/each}
</ul>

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
	.jobs {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 15rem), 1fr));
		gap: 1px;
		margin: 0;
		padding: 0;
		list-style: none;
		background: var(--ln);
	}
	li {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		min-width: 0;
		padding: var(--s-4) var(--card-pad);
		background: var(--sf);
		box-shadow: inset 4px 0 0 var(--stripe);
	}
	/* Phone: the name, then its links on the same line, then the bar (about 100px a job). */
	@media (max-width: 719.98px) {
		li {
			display: grid;
			grid-template-columns: minmax(0, 1fr) auto;
			grid-template-areas:
				'head links'
				'bar bar';
			align-items: center;
			padding-block: var(--s-2);
		}
		.head {
			grid-area: head;
		}
		.links {
			grid-area: links;
		}
		li > :global(.pb) {
			grid-area: bar;
		}
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
	}
	h3 {
		margin: 0;
		font-size: var(--t-base);
		font-weight: 700;
	}
	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--s-4);
		margin: 0;
	}
	a {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		font-size: var(--t-sm);
		font-weight: 600;
		color: var(--acc);
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	a:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
</style>
