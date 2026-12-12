<script lang="ts">
	// Team training (DESIGN.md "Team training"): the leaders' place in the Academy, so a leader
	// signs people off and gives learning inside the team's own Academy. Two views, one at a time:
	// the AV sign-off board (TrainingBoard, a move posts to /admin/training's board action, up
	// only, ask first) and assigned learning (AssignBoard and AssignGive, posting to
	// /admin/training/assigned). The view and the job come from the address, read here
	// (`viewParam`), so a switch asks the server for nothing. Nothing red, no countdowns; the
	// table view, job paths, courses and guides stay on /admin/training, linked from the header.
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import { SHEET_TRAINING_JOBS, TRAINING_INFO, type TrainingJob } from '#lib/admin-info.js';
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
	import TrainingBoard from '#lib/components/admin/TrainingBoard.svelte';
	import AssignBoard from '#lib/components/learning/AssignBoard.svelte';
	import AssignGive from '#lib/components/learning/AssignGive.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { Button, EmptyState, Segmented, Toolbar } from '#lib/components/ui/index.js';
	import { TEAM_TRAINING } from '#lib/team.js';
	import { viewParam } from '#lib/view-param.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const ASSIGNED = '/admin/training/assigned';
	type View = 'board' | 'assigned';
	const views = $derived<View[]>([
		...(data.board ? (['board'] as const) : []),
		...(data.assigned ? (['assigned'] as const) : [])
	]);
	const view = $derived(viewParam(page.url, 'view', views, views[0] ?? 'board'));
	const job = $derived(viewParam(page.url, 'job', SHEET_TRAINING_JOBS, 'sound') as TrainingJob);
	const go = (v: string, j: string) =>
		goto(v === 'board' ? `?view=board&job=${j}` : `?view=${v}`, { reset: false });

	let viewPick = $state<string>('board');
	let jobPick = $state<string>('sound');
	$effect(() => {
		viewPick = view;
		jobPick = job;
	});

	let giving = $state(false);
	const give = () => (giving = true);
</script>

<Seo title="Team training" noindex />

<div class="page-wrap page-col">
	<AcademyHeader
		current={TEAM_TRAINING}
		title="Team training"
		lede="Sign people off after a Sunday and give learning. Each person sees only their own."
	>
		{#snippet actions()}
			{#if view === 'assigned' && data.assigned}
				<Button icon="plus" onclick={give}>Give learning</Button>
			{/if}
			{#if can(page.data.myRoles, 'rota.read')}
				<Button variant="secondary" icon="route" href="/admin/training">All training pages</Button>
			{/if}
		{/snippet}
	</AcademyHeader>

	{#snippet viewSwitch()}
		<Segmented
			name="team-training-view"
			legend="What to show"
			options={[
				{ value: 'board', label: 'Sign off' },
				{ value: 'assigned', label: 'Assigned' }
			]}
			bind:value={viewPick}
			onchange={(v) => go(v, jobPick)}
		/>
	{/snippet}
	{#snippet jobPicker()}
		<Segmented
			name="team-training-job"
			legend="Job to show"
			options={SHEET_TRAINING_JOBS.map((j) => ({ value: j, label: TRAINING_INFO[j].job }))}
			bind:value={jobPick}
			onchange={(v) => go('board', v)}
		/>
	{/snippet}

	<div class="stack">
		{#if views.length > 1 || (view === 'board' && data.board?.training.length)}
			<div>
				<Toolbar
					label="Team training view"
					sheetTitle="Job to show"
					start={views.length > 1 ? viewSwitch : undefined}
					end={view === 'board' && data.board?.training.length ? jobPicker : undefined}
					active={view === 'board' ? 1 : 0}
				/>
			</div>
		{/if}

		{#if view === 'board' && data.board}
			{#if data.board.training.length === 0}
				<EmptyState title="Nobody is on the Training list yet" icon="route">
					People show here once they are on the rota's Training list.
				</EmptyState>
			{:else}
				<div class="stack">
					<TrainingBoard
						{job}
						tour="team-training"
						action="/admin/training?/board"
						training={data.board.training}
						profiles={data.board.profiles}
						progress={data.board.progress}
						signOffSunday={data.board.signOffSunday}
					/>
				</div>
			{/if}
		{:else if view === 'assigned' && data.assigned && data.things}
			<AssignBoard board={data.assigned} today={data.today} ongive={give} base={ASSIGNED} />
			<AssignGive
				bind:open={giving}
				base={ASSIGNED}
				things={data.things}
				people={data.assigned.map((p) => p.person)}
				today={data.today}
			/>
		{/if}
	</div>
</div>
