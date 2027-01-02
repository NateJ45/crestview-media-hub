<script lang="ts">
	// Who can do a job added in the hub (docs/DESIGN.md "Who can do it"): one mark per person,
	// the same three words as the training board. Only the names that changed are saved.
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';
	import { Button, Field, FieldGroup, Sheet } from '#lib/components/ui/index.js';
	import Notice from '#lib/components/content/Notice.svelte';

	let {
		open = $bindable(false),
		job,
		people,
		none = 'Nobody is on the schedule yet.',
		marks
	}: {
		open?: boolean;
		job: { key: string; team: string; name: string } | null;
		/** Full names of the people on rota. */
		people: string[];
		/** What an empty list says. */
		none?: string;
		/** `full name` to the mark, for this job. */
		marks: Record<string, string>;
	} = $props();

	const VALUES = ['Not trained', 'Training', 'Trained'];

	let was = $state<Record<string, string>>({});
	let now = $state<Record<string, string>>({});
	$effect(() => {
		if (!open) return;
		const start = untrack(() => Object.fromEntries(people.map((p) => [p, marks[p] ?? VALUES[0]])));
		was = start;
		now = { ...start };
		problem = '';
	});
	const changed = $derived(people.filter((p) => now[p] !== was[p]));

	let busy = $state(false);
	let problem = $state('');
</script>

<Sheet
	bind:open
	title="Who can do {job?.name ?? ''}"
	subtitle="Nobody is emailed."
	side="right"
	size="tall"
	dirty={changed.length > 0}
	note={busy ? 'Saving' : changed.length ? `${changed.length} changed.` : 'Change something first.'}
>
	<form
		id="marks-form"
		method="POST"
		action="?/marks"
		use:enhance={() => {
			busy = true;
			problem = '';
			return async ({ result, update }) => {
				busy = false;
				await update({ reset: false });
				if (result.type === 'success') open = false;
				else problem = String((result as { data?: { message?: string } }).data?.message ?? '');
			};
		}}
	>
		<input type="hidden" name="job" value={job?.key ?? ''} />
		<input type="hidden" name="team" value={job?.team ?? ''} />
		{#if problem}<Notice bad>{problem}</Notice>{/if}
		<FieldGroup label="People on the schedule">
			{#each people as p, i (p)}
				<Field
					label={p}
					id="mark-{i}"
					type="select"
					options={VALUES.map((v) => ({ value: v, label: v }))}
					bind:value={() => now[p] ?? VALUES[0], (v) => (now[p] = String(v))}
				/>
			{:else}
				<p class="quiet">{none}</p>
			{/each}
		</FieldGroup>
		{#each changed as p (p)}
			<input type="hidden" name="mark" value={JSON.stringify([p, was[p], now[p]])} />
		{/each}
	</form>
	{#snippet footer()}
		<Button type="submit" form="marks-form" disabled={busy || !changed.length}>Save</Button>
	{/snippet}
</Sheet>
