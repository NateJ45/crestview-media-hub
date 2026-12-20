<script lang="ts">
	// The recruiting goal's form (posts ?/goal), shown in a Sheet. Problems come back next to
	// their field; a save calls `onsaved` (the Sheet closes and a toast says so).
	import { untrack } from 'svelte';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { Button, Field } from '#lib/components/ui/index.js';
	import type { Answer } from './answer.js';

	let {
		goal,
		answer,
		today,
		onsaved
	}: {
		goal: { target: number; soundTarget: number; since: string; by: string } | null;
		answer: Answer | null;
		today: string;
		onsaved?: (message: string) => void;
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
	action="?show=health&/goal"
	use:busyEnhance={{
		busy: (b) => (saving = b),
		reset: false,
		after: (result) => {
			if (result.type === 'success') onsaved?.(String(result.data?.message ?? 'Saved.'));
		}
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
	{/if}
	<Button type="submit" busy={saving}>Save the goal</Button>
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
