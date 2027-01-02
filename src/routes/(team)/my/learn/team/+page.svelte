<script lang="ts">
	// Team training (DESIGN.md "Team training"): the leaders' place in the Academy, so a leader
	// signs people off, reads who is trained in what, sees who has passed which course and gives
	// learning inside the team's own Academy. Four views, one at a time, in one "Show" menu: Sign off
	// (TrainingNow: who is ready, one press each, then who is on the way; under it TrainingBoard for
	// one job, its menu beside its bar: a move posts to this page's board action, up only, ask first),
	// Levels (TrainingLevels: the table, a level saved from its
	// cell), Who has passed (CoursesGrid) and Assigned (AssignBoard and AssignGive). The view and
	// the job come from the address, read here (`viewParam`), so a switch asks the server for
	// nothing; the courses grid is the one exception (below). Someone who may only read (the pastor)
	// sees the board, the levels and the grid with no control. Nothing red, no countdowns.
	import { untrack } from 'svelte';
	import { goto, invalidate } from '$app/navigation';
	import { page } from '$app/state';
	import { SHEET_TRAINING_JOBS, TRAINING_INFO, type TrainingJob } from '#lib/admin-info.js';
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
	import TrainingBoard from '#lib/components/admin/TrainingBoard.svelte';
	import TrainingLevels from '#lib/components/admin/TrainingLevels.svelte';
	import TrainingNow from '#lib/components/admin/TrainingNow.svelte';
	import CoursesGrid from '#lib/components/courses/CoursesGrid.svelte';
	import AssignBoard from '#lib/components/learning/AssignBoard.svelte';
	import AssignGive from '#lib/components/learning/AssignGive.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import {
		Button,
		EmptyState,
		Field,
		SectionHeader,
		Toolbar,
		ViewMenu
	} from '#lib/components/ui/index.js';
	import { giveParam } from '#lib/learning-assign.js';
	import { busiestJob } from '#lib/training-now.js';
	import { TEAM_TRAINING } from '#lib/team.js';
	import { viewParam } from '#lib/view-param.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	type View = 'board' | 'levels' | 'passed' | 'assigned';
	const choices = $derived<{ value: View; label: string }[]>([
		...(data.board
			? [
					{ value: 'board' as const, label: 'Sign off' },
					{ value: 'levels' as const, label: 'Levels' },
					{ value: 'passed' as const, label: 'Who has passed' }
				]
			: []),
		...(data.assigned ? [{ value: 'assigned' as const, label: 'Assigned' }] : [])
	]);
	const view = $derived(
		viewParam(
			page.url,
			'view',
			choices.map((c) => c.value),
			choices[0]?.value ?? 'board'
		)
	);
	// The board opens where somebody needs a leader, and stays there while that is being put right.
	const opensOn = untrack(() => busiestJob(data.board?.learners ?? [], SHEET_TRAINING_JOBS));
	const job = $derived(viewParam(page.url, 'job', SHEET_TRAINING_JOBS, opensOn) as TrainingJob);
	const canEdit = $derived(data.parts.edit);

	const go = (v: string, j: string) =>
		goto(v === 'board' ? `?view=board&job=${j}` : `?view=${v}`, { reset: false });
	let jobPick = $state<string>(untrack(() => job));
	$effect.pre(() => {
		jobPick = job;
	});

	// The courses grid comes with the load only when the address asked for it then. Reached some
	// other way (Back across views, the menu), it is asked for once, here.
	$effect(() => {
		if (view === 'passed' && data.board && !data.grid) void invalidate('training:grid');
	});

	// "Find someone" filters the levels table.
	let q = $state('');

	// Give learning: a course's or guide's "Assign" arrives with ?give=kind:ref (read here, never in
	// the load) and opens the form on that thing.
	const start = $derived(giveParam(page.url.searchParams.get('give')));
	let giving = $state(false);
	let opened = false;
	$effect(() => {
		if (start && data.assigned && !opened) {
			opened = true;
			giving = true;
		}
	});
	const give = () => (giving = true);
</script>

<Seo title="Team training" noindex />

<div class="page-wrap page-col">
	<AcademyHeader current={TEAM_TRAINING} title="Team training">
		{#snippet actions()}
			{#if view === 'assigned' && data.assigned}
				<Button icon="plus" onclick={give}>Give learning</Button>
			{/if}
		{/snippet}
	</AcademyHeader>

	{#snippet viewSwitch()}
		<ViewMenu label="Show" options={choices} value={view} onpick={(v) => go(v, jobPick)} />
	{/snippet}
	{#snippet jobPicker()}
		<ViewMenu
			label="Job"
			options={SHEET_TRAINING_JOBS.map((j) => ({ value: j, label: TRAINING_INFO[j].job }))}
			value={jobPick}
			onpick={(v) => go('board', v)}
		/>
	{/snippet}
	{#snippet findSomeone()}
		<Field
			id="training-q"
			label="Find someone"
			hideLabel
			type="search"
			placeholder="Type a name"
			bind:value={q}
		/>
	{/snippet}

	<div class="stack">
		{#if choices.length > 1 || (view === 'levels' && data.board?.training.length)}
			<div>
				<Toolbar
					label="Team training view"
					tour="training-view"
					start={choices.length > 1 ? viewSwitch : undefined}
					search={view === 'levels' && data.board?.training.length ? findSomeone : undefined}
				/>
			</div>
		{/if}

		{#if view === 'board' && data.board}
			{#if data.board.training.length === 0}
				<EmptyState art="certificate" title="Nobody is learning a job yet" icon="route">
					Add people with their jobs, and how far along each one is shows here.
					{#snippet action()}
						<Button variant="secondary" href="/my/team/people?team=av">Open People</Button>
					{/snippet}
				</EmptyState>
			{:else}
				<TrainingNow learners={data.board.learners} today={data.today} {canEdit} />
				<section class="stack" aria-labelledby="board-h">
					<SectionHeader id="board-h" title="Everybody, one job at a time" />
					<TrainingBoard
						{job}
						tour="training-main"
						viewOnly={!canEdit}
						training={data.board.training}
						profiles={data.board.profiles}
						learners={data.board.learners}
						signOffSunday={data.board.signOffSunday}
						tools={jobPicker}
					/>
				</section>
			{/if}
		{:else if view === 'levels' && data.board}
			<TrainingLevels
				training={data.board.training}
				choices={data.board.choices}
				profiles={data.board.profiles}
				trainingJobs={data.board.trainingJobs}
				{canEdit}
				{q}
			/>
		{:else if view === 'passed' && data.board}
			{#if data.grid}<CoursesGrid grid={data.grid} />{/if}
		{:else if view === 'assigned' && data.assigned && data.things}
			<AssignBoard board={data.assigned} today={data.today} ongive={give} />
			<AssignGive
				bind:open={giving}
				things={data.things}
				people={data.assigned.map((p) => p.person)}
				today={data.today}
				{start}
			/>
		{/if}
	</div>
</div>
