<script lang="ts">
	// One compact row that echoes exactly which Sunday something is about: the date tile, the
	// service and its time, and the jobs. Used where a person is about to change that Sunday
	// ("I can't make it" in the sheet, on its page and on the emailed link's page), so all three
	// say it the same way. Still a description list for a screen reader.
	import { JobCell } from '#lib/components/ui/index.js';
	import { longDate } from '#lib/team.js';
	import type { JobTone } from '#lib/team.js';
	import DateTile from './DateTile.svelte';

	let {
		date,
		service,
		jobs
	}: {
		date: string;
		/** "Traditional, 9:30 am" (or a special service's note). */
		service: string;
		jobs: { slot: string; role: string; tone: JobTone }[];
	} = $props();
</script>

<div class="echo">
	<DateTile {date} tone={jobs[0]?.tone ?? 'none'} />
	<dl class="text">
		<div class="visually-hidden">
			<dt>Date</dt>
			<dd>{longDate(date)}</dd>
		</div>
		<div>
			<dt class="visually-hidden">Service</dt>
			<dd class="svc">{service}</dd>
		</div>
		<div>
			<dt class="visually-hidden">Your job</dt>
			<dd class="jobs">
				{#each jobs as j (j.slot)}
					<JobCell job={j.tone} name={j.role} />
				{:else}
					None
				{/each}
			</dd>
		</div>
	</dl>
</div>

<style>
	.echo {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		padding: var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf2);
		min-width: 0;
	}
	.text {
		display: grid;
		gap: var(--s-1);
		margin: 0;
		min-width: 0;
	}
	dd {
		margin: 0;
	}
	.svc {
		font-weight: var(--w-semi);
	}
	.jobs {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-3);
	}
	/* The job's name sits beside its stripe, not a fixed column away. */
	.jobs :global(.jc) {
		inline-size: auto;
	}
</style>
