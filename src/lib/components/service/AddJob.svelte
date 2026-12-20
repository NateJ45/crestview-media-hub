<script lang="ts">
	// "Add a job": the jobs a service does not have on this date, for the teams this person leads,
	// in the service page's panel. Adding one makes a single open place, the same write as the plus
	// beside a job (`?/needed`), and nobody is asked.
	import { Button } from '#lib/components/ui/index.js';
	import type { AddJob } from '#lib/service-lead.js';

	let {
		groups,
		busy,
		onadd
	}: {
		groups: { key: string; title: string; jobs: AddJob[] }[];
		busy: boolean;
		onadd: (group: string, job: AddJob) => void;
	} = $props();
</script>

{#each groups as g (g.key)}
	<section aria-labelledby="add-{g.key}">
		<h3 id="add-{g.key}">{g.title}</h3>
		<ul>
			{#each g.jobs as j (`${j.part}|${j.job}`)}
				<li>
					<span>{j.label}</span>
					<Button variant="secondary" size="sm" disabled={busy} onclick={() => onadd(g.key, j)}>
						Add<span class="visually-hidden"> {j.label}</span>
					</Button>
				</li>
			{/each}
		</ul>
	</section>
{:else}
	<p>Every job is on this date already.</p>
{/each}

<style>
	section + section {
		margin-top: var(--s-5);
	}
	h3 {
		margin: 0 0 var(--s-1);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		min-height: var(--row-table);
		padding: var(--s-1) 0;
		border-top: 1px solid var(--ln);
	}
	p {
		margin: 0;
		color: var(--ink2);
	}
</style>
