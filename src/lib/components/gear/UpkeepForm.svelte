<script lang="ts">
	// Add or edit one upkeep job (gear.manage). Posts to the page's `save` action; `id` set means
	// edit. A problem the server finds shows beside its field. No dates are typed for a job that
	// has been done: its next date is rolled from the last "Done".
	import { enhance } from '$app/forms';
	import { showFirstProblem } from '#lib/forms/first-problem.js';
	import { Button, Field } from '#lib/components/ui/index.js';
	import { UPKEEP_LIMITS, type UpkeepJob, type UpkeepProblems } from '#lib/gear-upkeep.js';

	let {
		job,
		items,
		guides,
		problems = {},
		oncancel,
		onsaved
	}: {
		job?: UpkeepJob;
		items: { id: string; name: string; room: string }[];
		guides: { slug: string; title: string }[];
		problems?: UpkeepProblems;
		oncancel: () => void;
		onsaved: () => void;
	} = $props();

	// The form opens on one job and is remounted per job, so the first value is the right one.
	// svelte-ignore state_referenced_locally
	const start = job;
	let what = $state(start?.what ?? '');
	let gearId = $state(start?.gearId ?? '');
	let room = $state(start?.room && !start?.gearId ? start.room : '');
	let everyN = $state(String(start?.everyN ?? 4));
	let everyUnit = $state<string>(start?.everyUnit ?? 'weeks');
	let role = $state(start?.role ?? '');
	let howto = $state(start?.howto ?? '');
	let guide = $state(start?.guide ?? '');
	let firstDue = $state('');
	let busy = $state(false);
	const id = start?.id ?? 'new';
</script>

<form
	method="POST"
	action="?/save"
	class="form"
	use:enhance={() => {
		busy = true;
		return async ({ result, update, formElement }) => {
			busy = false;
			await update({ reset: false });
			if (result.type === 'success') onsaved();
			else if (result.type === 'failure') await showFirstProblem(formElement);
		};
	}}
>
	{#if job}<input type="hidden" name="id" value={job.id} />{/if}
	<Field
		label="What needs doing"
		id="u-what-{id}"
		name="what"
		bind:value={what}
		max={UPKEEP_LIMITS.what}
		error={problems.what}
	/>
	<Field
		label="On which item"
		id="u-item-{id}"
		name="gearId"
		type="select"
		bind:value={gearId}
		options={[
			{ value: '', label: 'A room instead' },
			...items.map((g) => ({ value: g.id, label: g.room ? `${g.name} (${g.room})` : g.name }))
		]}
		error={problems.where}
	/>
	{#if !gearId}
		<Field label="Room" id="u-room-{id}" name="room" bind:value={room} max={UPKEEP_LIMITS.room} />
	{/if}
	<div class="row">
		<Field
			label="How often"
			id="u-n-{id}"
			name="everyN"
			type="number"
			min="1"
			bind:value={everyN}
			error={problems.every}
		/>
		<Field
			label="In"
			id="u-unit-{id}"
			name="everyUnit"
			type="select"
			bind:value={everyUnit}
			options={[
				{ value: 'weeks', label: 'weeks' },
				{ value: 'months', label: 'months' }
			]}
		/>
	</div>
	{#if !job?.lastDone}
		<Field
			label="First due"
			id="u-first-{id}"
			name="firstDue"
			type="date"
			bind:value={firstDue}
			optional
			hint="Blank means today."
			error={problems.firstDue}
		/>
	{/if}
	<Field
		label="Who usually does it"
		id="u-role-{id}"
		name="role"
		bind:value={role}
		max={UPKEEP_LIMITS.role}
		optional
		hint="A job or a role, like Sound team."
	/>
	<Field
		label="How to"
		id="u-how-{id}"
		name="howto"
		type="textarea"
		bind:value={howto}
		max={UPKEEP_LIMITS.howto}
		optional
		error={problems.howto}
	/>
	<Field
		label="Guide"
		id="u-guide-{id}"
		name="guide"
		type="select"
		bind:value={guide}
		options={[
			{ value: '', label: 'None' },
			...guides.map((g) => ({ value: g.slug, label: g.title }))
		]}
		optional
		error={problems.guide}
	/>
	<div class="actions">
		<Button type="submit" {busy} busyLabel="Saving">{job ? 'Save changes' : 'Add job'}</Button>
		<Button variant="quiet" type="button" onclick={oncancel}>Cancel</Button>
	</div>
</form>

<style>
	.form {
		display: grid;
		gap: var(--s-3);
		max-width: 36rem;
	}
	.row {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--s-3);
	}
	.actions {
		display: flex;
		gap: var(--s-2);
		flex-wrap: wrap;
	}
</style>
