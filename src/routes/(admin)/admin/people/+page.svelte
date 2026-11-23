<script lang="ts">
	// People: one row per person on the rota, a column per job showing Trained or Learning, a
	// search in the toolbar. A row opens that person's page. Status chips use one fixed status
	// style (TrainingChip); the job colour stays in the column header.
	import { TRAINING_INFO, TRAINING_JOBS } from '#lib/admin-info.js';
	import { DataTable, EmptyState, Field, Toolbar, TrainingChip } from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import AdminHeader from '../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	type Person = (typeof data.people)[number];

	let q = $state('');
	const shown = $derived(
		data.people.filter((p) => p.rota.toLowerCase().includes(q.trim().toLowerCase()))
	);
	const cell = (p: Person, job: (typeof TRAINING_JOBS)[number]) =>
		p.jobs.find((j) => j.job === job);
	const level = (p: Person, job: (typeof TRAINING_JOBS)[number]) => {
		const j = cell(p, job);
		return j?.level === 'Trained' ? 'trained' : j?.level === 'Training' ? 'learning' : 'none';
	};
	const words = (p: Person, job: (typeof TRAINING_JOBS)[number]) => {
		const j = cell(p, job);
		const l = level(p, job);
		if (l === 'trained') return 'Trained';
		if (l === 'learning') return 'Learning';
		return j?.done ? `${j.done} of ${j.total} steps` : 'Not trained';
	};

	const columns: Column<Person>[] = [
		{ key: 'rota', label: 'Name', type: 'person', sortable: true },
		...TRAINING_JOBS.map((job): Column<Person> => ({
			key: job,
			label: TRAINING_INFO[job].job,
			type: 'custom',
			value: (p) => words(p, job)
		}))
	];
</script>

<AdminHeader
	status="{data.people.length} {data.people.length === 1 ? 'person' : 'people'} on the rota"
/>

<div class="stack">
	<Toolbar label="Find someone">
		{#snippet search()}
			<div style="max-width: 420px">
				<Field
					id="people-q"
					label="Find someone"
					type="search"
					icon="search"
					placeholder="Name"
					autocomplete="off"
					bind:value={q}
				/>
			</div>
		{/snippet}
	</Toolbar>

	<DataTable
		{columns}
		rows={shown}
		rowKey={(p) => p.rota}
		caption="Everyone on the rota"
		href={(p) => `/admin/people/${encodeURIComponent(p.rota)}`}
	>
		{#snippet cell(p, col)}
			{@const job = col.key as (typeof TRAINING_JOBS)[number]}
			<TrainingChip level={level(p, job)} words={words(p, job)} />
		{/snippet}
		{#snippet empty()}
			<EmptyState title="Nobody by that name" icon="team" />
		{/snippet}
	</DataTable>
</div>
