<script lang="ts">
	// The line on the "Your next Sunday" ticket that changes with the week (church time,
	// `weekPhase` in src/lib/arrival.ts): early in the week, what is coming and when the order
	// of worship arrives; Thursday to Saturday, when to arrive for each job and the checklist;
	// on the day, the way into This Sunday. Nothing here changes the yes / change-my-mind row.
	import { serviceName, jobName } from '#lib/catalog.js';
	import Icon from '#lib/components/Icon.svelte';
	import { Button, SegMeter } from '#lib/components/ui/index.js';
	import { ORDER_ARRIVES, type WeekPhase } from '#lib/arrival.js';
	import { withAmPm } from '#lib/team.js';
	import type { MyJob, ReadyCard } from '#lib/server/team-sundays.js';

	let {
		phase,
		jobs,
		orderIn,
		ready,
		arrive = null
	}: {
		phase: WeekPhase;
		jobs: MyJob[];
		orderIn: boolean;
		ready: ReadyCard | null;
		/** The ticket's own "Arrive by" ("10:15 am"), or null. */
		arrive?: string | null;
	} = $props();

	// The ticket already says "Arrive by" in big type and has a Checklist tile in its ways, so
	// this note repeats neither: it lists only arrival times that differ from the ticket's.
	const arrivals = $derived(jobs.filter((j) => j.arrive && withAmPm(j.arrive) !== arrive));
</script>

{#if phase !== 'later'}
	<div class="wn {phase}" role="group" aria-label="This week">
		{#if phase === 'early'}
			<p class="line">
				<Icon name="calendar" size={20} />
				<span>
					{#if orderIn}
						The order of worship is in.
					{:else}
						Coming up this week. The order of worship usually arrives on {ORDER_ARRIVES}.
					{/if}
				</span>
			</p>
			{#if orderIn}
				<div class="acts">
					<Button variant="quiet" href="/my/schedule/next?tab=order" iconEnd="arrow-right">
						Read the order
					</Button>
				</div>
			{/if}
		{:else if phase === 'close'}
			<p class="line">
				<Icon name="clock" size={20} />
				{#if arrivals.length}
					<span class="arr">
						{#each arrivals as j (j.slot)}
							<span>
								Arrive by <strong>{withAmPm(j.arrive!)}</strong> for {jobName(j.role)}, {serviceName(
									j.service
								)}
							</span>
						{/each}
					</span>
				{:else if arrive}
					<span>Getting close. Run through your checklist before Sunday.</span>
				{:else}
					<span>Getting close. The note on the rota has the times.</span>
				{/if}
			</p>
			{#if ready && ready.checklistSteps > 0}
				<SegMeter value={ready.checklistDone} max={ready.checklistSteps} label="Your checklist" />
			{/if}
		{:else}
			<p class="line">
				<Icon name="live" size={20} />
				<span>It's today. The service page has the whole team and the order of the service.</span>
			</p>
			<div class="acts">
				<Button variant="secondary" href="/my/schedule/next" iconEnd="arrow-right">
					Open the service page
				</Button>
			</div>
		{/if}
	</div>
{/if}

<style>
	.wn {
		display: grid;
		gap: var(--s-3);
		padding: var(--s-4);
		border-radius: var(--r-sm);
		background: var(--sf);
		border: 1px solid var(--ln);
	}
	.line {
		display: flex;
		align-items: flex-start;
		gap: var(--s-3);
		margin: 0;
		color: var(--ink);
	}
	.line :global(svg) {
		flex: none;
		margin-block-start: var(--s-h);
		color: var(--sky);
	}
	.arr {
		display: grid;
		gap: var(--s-1);
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
</style>
