<script lang="ts">
	// Add or edit one decision (posts ?/decision; an id means edit), shown in a Sheet. Problems
	// sit by the field; a save calls `onsaved` (the Sheet closes and a toast says so).
	import { untrack } from 'svelte';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { Button, Field } from '#lib/components/ui/index.js';
	import { STATUS_WORDS, type Answer } from './answer.js';

	let {
		decision,
		answer,
		onsaved
	}: {
		decision?: {
			id: string;
			title: string;
			owner: string;
			by: string;
			status: string;
			note: string;
		};
		answer: Answer | null;
		onsaved?: (message: string) => void;
	} = $props();

	const start = untrack(() => decision);
	const id = start?.id ?? '';
	const key = id ? `dec-${id}` : 'dec-new';
	let title = $state(start?.title ?? '');
	let owner = $state(start?.owner ?? '');
	let by = $state(start?.by ?? '');
	let status = $state(start?.status ?? 'open');
	let note = $state(start?.note ?? '');
	let saving = $state(false);

	const mine = $derived(answer?.form === 'decision' && (answer.id ?? '') === id ? answer : null);
	const err = (field: string) => (mine?.field === field ? (mine.problem ?? null) : null);
	const statuses = Object.entries(STATUS_WORDS).map(([value, s]) => ({ value, label: s.label }));
</script>

<form
	class="dec-form"
	method="POST"
	action="?show=health&/decision"
	use:busyEnhance={{
		busy: (b) => (saving = b),
		reset: false,
		after: (result) => {
			if (result.type === 'success') onsaved?.(String(result.data?.message ?? 'Saved.'));
		}
	}}
>
	{#if id}<input type="hidden" name="id" value={id} />{/if}
	<Field
		label="What is being decided"
		id="{key}-title"
		name="title"
		bind:value={title}
		error={err('title')}
	/>
	<div class="pair">
		<Field label="Who owns it" id="{key}-owner" name="owner" bind:value={owner} />
		<Field
			label="Decide by (optional)"
			id="{key}-by"
			name="by"
			type="date"
			bind:value={by}
			error={err('by')}
		/>
		<Field
			label="Status"
			id="{key}-status"
			name="status"
			type="select"
			options={statuses}
			bind:value={status}
			error={err('status')}
		/>
	</div>
	<Field
		label="Note (optional)"
		id="{key}-note"
		name="note"
		type="textarea"
		rows={3}
		bind:value={note}
	/>
	{#if mine?.problem && !mine.field}
		<p class="adm-problem" role="alert">{mine.problem}</p>
	{/if}
	<Button type="submit" variant="primary" busy={saving}>
		{id ? 'Save changes' : 'Add the decision'}
	</Button>
</form>

<style>
	.dec-form {
		display: flex;
		flex-direction: column;
		align-items: stretch;
		gap: var(--s-3);
		min-width: 0;
	}
	.dec-form :global(button) {
		align-self: flex-start;
	}
	.pair {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 180px), 1fr));
		gap: var(--s-3) var(--s-4);
	}
</style>
