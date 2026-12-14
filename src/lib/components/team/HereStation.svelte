<script lang="ts">
	// The station card on the booth page (`/my/here`): who you are and what you are on today,
	// read only (DESIGN.md "I'm here").
	import { serviceName, jobName } from '#lib/catalog.js';
	import { withAmPm } from '#lib/team.js';

	interface Job {
		slot: string;
		role: string;
		service: string;
		time?: string | null;
		arrive?: string | null;
		room?: string | null;
	}
	let { first, jobs }: { first: string; jobs: Job[] } = $props();

	const roles = $derived(
		jobs.length === 1
			? jobName(jobs[0].role)
			: jobs.map((j) => jobName(j.role)).join(jobs.length === 2 ? ' and ' : ', ')
	);
	const jobLine = (j: Job) =>
		[
			`${serviceName(j.service)}${j.time ? ` ${withAmPm(j.time)}` : ''}`,
			j.arrive ? `arrive by ${withAmPm(j.arrive)}` : null,
			j.room
		]
			.filter(Boolean)
			.join(', ');
</script>

<div class="station">
	<h2>{first}, you're on {roles}</h2>
	<ul>
		{#each jobs as j (j.slot)}
			<li>
				{#if jobs.length > 1}<strong>{jobName(j.role)}:</strong>{/if}
				{jobLine(j)}
			</li>
		{/each}
	</ul>
</div>

<style>
	h2 {
		margin: 0;
		font-size: var(--t-lg);
		line-height: var(--lh-snug);
	}
	ul {
		margin: var(--s-1) 0 0;
		padding: 0;
		list-style: none;
		color: var(--ink2);
	}
</style>
