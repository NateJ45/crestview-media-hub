<script lang="ts">
	// People: one row per person on the rota, a column per job showing Trained or Learning, a
	// search in the toolbar. A row opens that person's page.
	import { TRAINING_INFO, TRAINING_JOBS } from '#lib/admin-info.js';
	import { DataTable, EmptyState, Field, Toolbar } from '#lib/components/ui/index.js';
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
	const words = (p: Person, job: (typeof TRAINING_JOBS)[number]) => {
		const j = cell(p, job);
		if (!j) return '';
		if (j.level === 'Trained') return 'Trained';
		if (j.level === 'Training') return 'Learning';
		return j.done ? `${j.done} of ${j.total} steps` : '';
	};

	const columns: Column<Person>[] = [
		{ key: 'rota', label: 'Name', type: 'person', sortable: true },
		...TRAINING_JOBS.map((job): Column<Person> => ({
			key: job,
			label: TRAINING_INFO[job].job,
			type: 'chip',
			value: (p) => words(p, job),
			tone: (p) => {
				const w = words(p, job);
				return w === 'Trained'
					? (TRAINING_INFO[job].tone as 'sound' | 'pp' | 'stream' | 'cam')
					: w === 'Learning'
						? 'info'
						: 'neutral';
			}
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
				<Field id="people-q" label="Find someone" type="search" autocomplete="off" bind:value={q} />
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
		{#snippet empty()}
			<EmptyState title="Nobody by that name" icon="team" />
		{/snippet}
	</DataTable>
</div>
