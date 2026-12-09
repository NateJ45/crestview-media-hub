<script lang="ts">
	// People: one row per person on the rota, a column per job showing Trained or Learning, a
	// search and a job filter in the toolbar (phone cards list only the jobs someone is on). A row opens that person's page. Status chips use one fixed status
	// style (TrainingChip); the job colour stays in the column header.
	import { page } from '$app/state';
	import { can as may } from '#lib/capabilities.js';
	import { TRAINING_INFO, TRAINING_JOBS } from '#lib/admin-info.js';
	import {
		Button,
		DataTable,
		EmptyState,
		FilterBar,
		TrainingChip
	} from '#lib/components/ui/index.js';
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
	const jobOptions = TRAINING_JOBS.map((j) => ({ value: j, label: TRAINING_INFO[j].job }));
	// What is in force, as removable chips under the toolbar (with Clear and the result count).
	const applied = $derived([
		...(can
			? [
					{
						key: 'job',
						label: `${TRAINING_INFO[can as (typeof TRAINING_JOBS)[number]].job}, trained or learning`,
						onremove: () => (can = '')
					}
				]
			: []),
		...(q.trim() ? [{ key: 'q', label: `Name: ${q.trim()}`, onremove: () => (q = '') }] : [])
	]);
	const clearAll = () => {
		can = '';
		q = '';
	};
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
		<!-- One look at a person, with the leaders' part, is in the team directory (DESIGN.md "Team directory and profiles"). -->
		{#if may(page.data.myRoles, 'team.directory')}
			<Button href="/my/team" variant="secondary" icon="team">Team directory</Button>
		{/if}
	{/snippet}
</AdminHeader>

<div class="stack">
	<!-- One row: who (Everyone, Under 18s), the search, the job filter; what is in force is a chip under it. -->
	<FilterBar
		tour="list-tools"
		label="Find someone"
		searchLabel="Find someone"
		placeholder="Find someone"
		bind:q
		filters={[
			{
				key: 'job',
				label: 'Trained or learning on',
				any: 'Every job',
				value: can,
				onpick: (v) => (can = v),
				options: jobOptions
			}
		]}
		{applied}
		onclear={clearAll}
		count={applied.length ? `${shown.length} of ${data.people.length} people` : undefined}
	>
		{#snippet lead()}
			{#if data.under18 !== null}
				<PeopleChips on="everyone" count={data.under18} />
			{/if}
		{/snippet}
	</FilterBar>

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
