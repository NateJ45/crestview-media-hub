<script lang="ts">
	// "Recruiting goal": people joined against the target, the sound aim and days left. Setting
	// or editing the goal opens a Sheet (a side panel from 1024px, a bottom sheet on phones), so
	// the card reads as numbers, not a form; a save closes it and a toast confirms.
	import { Button, EmptyState, ProgressBar, Sheet } from '#lib/components/ui/index.js';
	import { toast } from '#lib/toast.svelte.js';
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

	let editing = $state(false);
	function saved(message: string) {
		editing = false;
		toast.show({ message, tone: 'ok' });
	}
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
		<div>
			<Button variant="secondary" size="sm" icon="edit" onclick={() => (editing = true)}>
				Edit the goal
			</Button>
		</div>
	</div>
{:else}
	<EmptyState title="No goal set" icon="team">
		Set how many people to recruit by when, and how many of them for sound. Joined enquiries count
		toward it.
		{#snippet action()}
			<Button variant="secondary" icon="plus" onclick={() => (editing = true)}>Set a goal</Button>
		{/snippet}
	</EmptyState>
{/if}

<Sheet
	bind:open={editing}
	title={goal ? 'Edit the recruiting goal' : 'Set a recruiting goal'}
	side="right"
>
	{#if editing}<GoalForm {goal} {answer} {today} onsaved={saved} />{/if}
</Sheet>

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
