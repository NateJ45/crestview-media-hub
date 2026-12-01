<script lang="ts">
	// People: one row per person on the rota, a column per job showing Trained or Learning, a
	// search and a job filter in the toolbar (phone cards list only the jobs someone is on). A row opens that person's page. Status chips use one fixed status
	// style (TrainingChip); the job colour stays in the column header.
	import { TRAINING_INFO, TRAINING_JOBS } from '#lib/admin-info.js';
	import { DataTable, EmptyState, Field, Toolbar, TrainingChip } from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import JoinLink from '#lib/components/admin/JoinLink.svelte';
	import PeopleList from '#lib/components/admin/PeopleList.svelte';
	import PeopleChips from '#lib/components/minors/PeopleChips.svelte';
	import AdminHeader from '../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	type Person = (typeof data.people)[number];

	let q = $state('');
	let can = $state('');
	const shown = $derived(
		data.people.filter(
			(p) =>
				p.rota.toLowerCase().includes(q.trim().toLowerCase()) &&
				(!can || level(p, can as (typeof TRAINING_JOBS)[number]) !== 'none')
		)
	);
	const jobOptions = [
		{ value: '', label: 'Every job' },
		// The label is hidden in the toolbar, so each option says what it filters on.
		...TRAINING_JOBS.map((j) => ({
			value: j,
			label: `${TRAINING_INFO[j].job}, trained or learning`
		}))
	];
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

	// A phone row's one line: how many jobs they are trained on, and how many they are learning.
	const phoneRows = $derived(
		shown.map((p) => {
			const trained = TRAINING_JOBS.filter((j) => level(p, j) === 'trained').length;
			const learning = TRAINING_JOBS.filter((j) => level(p, j) === 'learning').length;
			return {
				name: p.rota,
				href: `/admin/people/${encodeURIComponent(p.rota)}`,
				meta:
					trained + learning === 0
						? 'Not trained on a job yet'
						: [trained && `Trained on ${trained}`, learning && `learning ${learning}`]
								.filter(Boolean)
								.join(', ')
			};
		})
	);

	const columns: Column<Person>[] = [
		{ key: 'rota', label: 'Name', type: 'person', sortable: true },
		...TRAINING_JOBS.map((job): Column<Person> => ({
			key: job,
			label: TRAINING_INFO[job].job,
			type: 'custom',
			value: (p) => words(p, job),
			phoneHide: (p) => level(p, job) === 'none'
		}))
	];
</script>

<AdminHeader
	status="{data.people.length} {data.people.length === 1 ? 'person' : 'people'} on the rota"
>
	{#snippet actions()}
		<JoinLink variant="primary" />
	{/snippet}
</AdminHeader>

<div class="stack">
	<!-- One row from 640px: who (Everyone, Under 18s), the search, the job filter. -->
	<Toolbar tour="list-tools" label="Find someone" active={can ? 1 : 0}>
		{#snippet start()}
			{#if data.under18 !== null}
				<PeopleChips on="everyone" count={data.under18} />
			{/if}
		{/snippet}
		{#snippet search()}
			<Field
				id="people-q"
				label="Find someone"
				hideLabel
				type="search"
				icon="search"
				placeholder="Find someone"
				autocomplete="off"
				bind:value={q}
			/>
		{/snippet}
		{#snippet end()}
			<Field
				id="people-job"
				label="Trained or learning on"
				hideLabel
				type="select"
				options={jobOptions}
				bind:value={can}
			/>
		{/snippet}
	</Toolbar>

	<PeopleList rows={phoneRows}>
		{#snippet empty()}Try another name, or choose Every job.{/snippet}
		{#snippet table()}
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
					<EmptyState title="Nobody matches that" icon="team">
						Try another name, or choose Every job.
					</EmptyState>
				{/snippet}
			</DataTable>
		{/snippet}
	</PeopleList>
</div>
