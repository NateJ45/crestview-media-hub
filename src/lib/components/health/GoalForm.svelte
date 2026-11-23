<script lang="ts">
	// The recruiting goal's form (posts ?/goal). Problems come back next to their field.
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { Button, Field } from '#lib/components/ui/index.js';
	import type { Answer } from './answer.js';

	let {
		goal,
		answer,
		today
	}: {
		goal: { target: number; soundTarget: number; since: string; by: string } | null;
		answer: Answer | null;
		today: string;
	} = $props();

	const start = untrack(() => goal);
	let target = $state(String(start?.target ?? ''));
	let soundTarget = $state(String(start?.soundTarget ?? ''));
	let since = $state(start?.since ?? untrack(() => today));
	let by = $state(start?.by ?? '');
	let saving = $state(false);

	const mine = $derived(answer?.form === 'goal' ? answer : null);
	const err = (field: string) => (mine?.field === field ? (mine.problem ?? null) : null);
</script>

<form
	class="goal-form"
	method="POST"
	action="?/goal"
	use:enhance={() => {
		saving = true;
		return async ({ update }) => {
			await update({ reset: false });
			saving = false;
		};
	}}
>
	<div class="pair">
		<Field
			label="People to recruit"
			id="goal-target"
			name="target"
			type="number"
			min="1"
			max="50"
			inputmode="numeric"
			bind:value={target}
			error={err('target')}
		/>
		<Field
			label="Of them, on sound"
			id="goal-sound"
			name="soundTarget"
			type="number"
			min="0"
			max="50"
			inputmode="numeric"
			bind:value={soundTarget}
			error={err('soundTarget')}
		/>
		<Field
			label="Count people who joined from"
			id="goal-since"
			name="since"
			type="date"
			bind:value={since}
			error={err('since')}
		/>
		<Field label="By" id="goal-by" name="by" type="date" bind:value={by} error={err('by')} />
	</div>
	{#if mine?.problem && !mine.field}
		<p class="adm-problem" role="alert">{mine.problem}</p>
	{:else if mine?.message}
		<p class="adm-saved" role="status">{mine.message}</p>
	{/if}
	<Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save the goal'}</Button>
</form>

<style>
	.goal-form {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-3);
		min-width: 0;
	}
	.pair {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr));
		gap: var(--s-3) var(--s-4);
		width: 100%;
	}
</style>
