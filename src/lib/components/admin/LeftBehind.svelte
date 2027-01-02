<script lang="ts">
	// The jobs someone still holds when a leader takes them off the schedule or gives them a last
	// Sunday (server/leaving.ts): they are listed, and opened for cover with the same save.
	import { FieldGroup, Switch } from '#lib/components/ui/index.js';
	import { fmtDay } from '#lib/admin-format.js';
	import { expand } from '#lib/motion.js';

	let {
		who,
		jobs,
		off,
		after = '',
		open = $bindable()
	}: {
		who: string;
		/** What the save would leave behind; `mine` = this leader may open it. */
		jobs: { key: string; date: string; job: string; mine: boolean }[];
		/** Being set Not on rota (not just given a last Sunday). */
		off: boolean;
		/** The last Sunday just picked (yyyy-mm-dd): the question is about the jobs after it. */
		after?: string;
		open: boolean;
	} = $props();

	const mine = $derived(jobs.filter((j) => j.mine).length);
	const theirs = $derived(jobs.length - mine);
	const them = $derived(mine === 1 ? 'it' : 'them');
</script>

<!-- Its own wrapper, so it needs the rule a second FieldGroup would have had. -->
<div class="left" transition:expand>
	<FieldGroup
		label="{who} is still down for {jobs.length} {jobs.length === 1 ? 'job' : 'jobs'}{after
			? ` after ${fmtDay(after)}`
			: ''}"
	>
		<ul>
			{#each jobs as j (j.key)}
				<li><span class="day">{fmtDay(j.date)}</span> <span>{j.job}</span></li>
			{/each}
		</ul>
		{#if mine}
			<div class="ask">
				<span>Open {them} for cover</span>
				<Switch box bind:checked={open} label="Open {them} for cover" name="openJobs" />
			</div>
			<p>
				{#if open}
					Saving takes {who} off {mine === 1 ? 'it' : 'these'}, and each open job waits in Needs you
					until someone takes it. {off
						? `${who} is not emailed about it,`
						: `${who} may get the usual note that those Sundays changed,`} and past Sundays stay as they
					are.
				{:else}
					{who} stays on {mine === 1 ? 'it' : 'these'}, and the Schedule will still say filled.
				{/if}
			</p>
		{/if}
		{#if theirs}
			<p>
				{theirs === 1 ? 'One is' : `${theirs} are`} Photo or Video: a Creative leader opens
				{theirs === 1 ? 'it' : 'those'} from the Schedule.
			</p>
		{/if}
	</FieldGroup>
</div>

<style>
	.left {
		margin-top: var(--s-6);
		padding-top: var(--s-5);
		border-top: 1px solid var(--ln);
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--s-3);
		padding-block: var(--s-1);
		border-bottom: 1px solid var(--ln);
		font-size: var(--t-sm);
	}
	.day {
		min-width: 7em;
		font-weight: var(--w-semi);
	}
	.ask {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		min-height: var(--tap);
	}
	p {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
</style>
