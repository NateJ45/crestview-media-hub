<script lang="ts">
	// "Recruiting goal": people joined against the target, the sound aim, days left and an Edit
	// disclosure; with no goal, an empty state and the form.
	import { EmptyState, ProgressBar } from '#lib/components/ui/index.js';
	import Disclose from './Disclose.svelte';
	import GoalForm from './GoalForm.svelte';
	import type { Answer } from './answer.js';
	import { dayWordsYear, plural } from './dates.js';
	import './health.css';

	let {
		goal,
		sound,
		answer,
		today
	}: {
		goal: {
			target: number;
			soundTarget: number;
			since: string;
			by: string;
			joined: number;
			daysLeft: number;
		} | null;
		sound: { trained: number; needed: number } | undefined;
		answer: Answer | null;
		today: string;
	} = $props();
</script>

{#if goal}
	<div class="goal">
		<ProgressBar
			value={goal.joined}
			max={goal.target}
			label="Joined since {dayWordsYear(goal.since)}"
			unit="joined"
			status={goal.joined >= goal.target ? 'Reached' : undefined}
			statusTone="ok"
		/>
		<p class="hl-calm">
			{#if goal.soundTarget}
				Aim: {goal.soundTarget} of them on sound. Sound has {sound?.trained ?? 0} trained of
				{sound?.needed ?? 0} needed today.
			{:else}
				No sound target set.
			{/if}
		</p>
		<p class="days">
			<strong>{plural(goal.daysLeft, 'day', 'days')} left</strong>
			<span>to {dayWordsYear(goal.by)}</span>
		</p>
		<p class="hl-fine">
			Counts enquiries moved to Joined on the <a href="/admin/enquiries">enquiries board</a>.
		</p>
		<Disclose label="Edit the goal">
			<GoalForm {goal} {answer} {today} />
		</Disclose>
	</div>
{:else}
	<EmptyState title="No goal set" icon="team">
		Set how many people to recruit by when, and how many of them for sound. Joined enquiries count
		toward it.
	</EmptyState>
	<GoalForm goal={null} {answer} {today} />
{/if}

<style>
	.goal {
		display: flex;
		flex-direction: column;
		align-items: stretch;
		gap: var(--s-3);
	}
	.goal .hl-fine {
		margin: 0;
	}
	.days {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		align-items: baseline;
	}
	.days strong {
		font-size: var(--t-lg);
		font-variant-numeric: tabular-nums;
	}
	.days span {
		color: var(--ink2);
	}
</style>
