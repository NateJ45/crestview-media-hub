<script lang="ts">
	import { linkGroup } from '#lib/components/ui/context-menu.svelte.js';
	// Training: who can do which job. The table has one row per person and a level for each job,
	// a quiet chip until pressed, then saved from the cell (TrainingCell and EditCell: choose, then
	// Save; Enter saves, Esc puts it back). One Toolbar row under the tabs holds the view switch,
	// "Find someone" and, on the board, the job.
	// ?view=board shows one job at a time as a board (Not started, Learning, Trained): cards move
	// up only, each move asks first, and it is a Sunday sign-off that writes the Training tab
	// (server/training-board.ts), never a second write path.
	import { goto, invalidate } from '$app/navigation';
	import { page } from '$app/state';
	import { trainingView } from '#lib/admin-views.js';
	import { can } from '#lib/capabilities.js';
	import {
		TRAINING_INFO,
		SHEET_TRAINING_JOBS,
		cellKey,
		sheetTrainingJobs,
		type TrainingJob
	} from '#lib/admin-info.js';
	import { CellEdits } from '#lib/admin-cells.svelte.js';
	import BoardBar from '#lib/components/admin/BoardBar.svelte';
	import CoursesGrid from '#lib/components/courses/CoursesGrid.svelte';
	import TrainingCard from '#lib/components/admin/TrainingCard.svelte';
	import {
		Badge,
		Button,
		ConfirmSheet,
		DataTable,
		EmptyState,
		Field,
		KpiStrip,
		Segmented,
		StageBoard,
		Toolbar
	} from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import { postMove } from '#lib/stage-board-client.js';
	import { boardConfirmLabel, boardMoveEffect, firstName } from '#lib/signoff-words.js';
	import { longDate } from '#lib/team.js';
	import {
		TRAINING_STAGES,
		canMoveUp,
		stageOfLevel,
		type TrainingStage
	} from '#lib/training-board.js';
	import AdminHeader from '../AdminHeader.svelte';
	import TrainingCell from '#lib/components/admin/TrainingCell.svelte';
	import EditCell from '#lib/components/admin/EditCell.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	type Row = (typeof data.training)[number];
	type Job = TrainingJob;
	// The four Sheet jobs, plus Photo and Video when the Sheet's Training tab has those columns.
	const sheetJobs = $derived(sheetTrainingJobs(data.trainingJobs));

	const edits = new CellEdits();
	let q = $state('');
	const options = $derived(data.choices.map((c) => ({ value: c, label: c })));
	const count = (job: Job, level: string) => data.training.filter((t) => t[job] === level).length;
	const list = $derived(
		data.training.filter((t) => t.name.toLowerCase().includes(q.trim().toLowerCase()))
	);
	/** A class for the level, so Trained and Training read at a glance (words stay in the box). */
	const lvl = (v: string) =>
		v === 'Trained' ? 'lvl-trained' : v === 'Training' ? 'lvl-training' : '';

	const columns = $derived<Column<Row>[]>([
		{ key: 'name', label: 'Name', type: 'custom', role: 'primary', minWidth: '11rem' },
		// A phone row: the name, then each job as a small tile (label over level), two a line.
		...sheetJobs.map((job): Column<Row> => ({
			key: job,
			label: TRAINING_INFO[job].job,
			type: 'custom',
			role: 'tile',
			minWidth: '9.5rem'
		}))
	]);

	// ---- The board -------------------------------------------------------------------------
	// The view and the job come from the address, here in the browser: the load holds the table
	// and the board, so a switch draws at once and asks the server for nothing.
	const pick = $derived(trainingView(page.url.searchParams));
	// The courses grid comes with the load only when the address asked for it then. Reached
	// some other way (Back across views), it is asked for once, here.
	$effect(() => {
		if (pick.view === 'courses' && !data.grid) void invalidate('training:grid');
	});
	const job = $derived(pick.job as Job);
	const jobWord = $derived(TRAINING_INFO[job].job);
	const go = (view: string, j: string) =>
		goto(view === 'board' ? `?view=board&job=${j}` : '?', { reset: false });
	let view = $state('table');
	let jobPick = $state('sound');
	$effect(() => {
		view = pick.view;
		jobPick = pick.job;
	});

	type Card = {
		id: string;
		stage: TrainingStage;
		name: string;
		/** The rota name when the Roster has this person (a move needs it). */
		rota: string | undefined;
		done: number;
		total: number;
	};
	const cards = $derived<Card[]>(
		data.training.map((t) => {
			const rota = data.profiles[t.name];
			const p = rota ? data.progress[rota]?.[job] : undefined;
			return {
				id: t.name,
				stage: stageOfLevel(t[job] ?? ''),
				name: t.name,
				rota,
				done: p?.done ?? 0,
				total: p?.total ?? 0
			};
		})
	);
	// The board as it shows (a move counts at once), for the meter above it.
	let shown = $state<Card[]>([]);
	const trainedNow = $derived(shown.filter((c) => c.stage === 'trained').length);
	const canMove = (c: Card, to: string) => !!c.rota && canMoveUp(c.stage, to as TrainingStage);

	// Ask first: a move writes the rota Sheet.
	let ask = $state<{ card: Card; to: string; resolve: (ok: boolean) => void } | null>(null);
	let askOpen = $state(false);
	let sunday = $state('');
	const confirm = (card: Card, to: string) =>
		new Promise<boolean>((resolve) => {
			sunday = data.signOffSunday;
			ask = { card, to, resolve };
			askOpen = true;
		});
	function answer(ok: boolean) {
		const a = ask;
		ask = null;
		askOpen = false;
		a?.resolve(ok);
	}
	// Esc, the Close handle or a click outside count as "not now".
	$effect(() => {
		if (!askOpen && ask) answer(false);
	});
	// Only moves up to Learning or Trained exist (a move to Not started is never offered).
	const toStage = $derived(ask?.to === 'learning' || ask?.to === 'trained' ? ask.to : null);
	const toWord = $derived(TRAINING_STAGES.find((s) => s.id === ask?.to)?.label ?? '');
	const sundayWords = (iso: string) =>
		/^\d{4}-\d{2}-\d{2}$/.test(iso) ? longDate(iso) : 'Pick a date';
</script>

<AdminHeader
	back={pick.view === 'courses' ? { href: '/admin/courses', label: 'Courses' } : undefined}
>
	{#snippet meta()}
		{#if edits.unsaved > 0}<Badge tone="warn" dot>{edits.unsaved} not saved yet</Badge>{/if}
	{/snippet}
	{#snippet actions()}
		{#if pick.view !== 'courses' && can(page.data.myRoles, 'learning.assign')}
			<Button variant="secondary" icon="route" href="/admin/training/assigned">
				Assigned learning
			</Button>
		{/if}
		{#if pick.view === 'table' && data.training.length}
			<Button data-tour="sign-off" icon="check" href="?view=board&job={jobPick}">
				Sign off a Sunday
			</Button>
		{/if}
	{/snippet}
</AdminHeader>

{#snippet viewSwitch()}
	<Segmented
		name="training-view"
		tour="training-view"
		legend="How to show training"
		options={[
			{ value: 'table', label: 'Table' },
			{ value: 'board', label: 'Board' }
		]}
		bind:value={view}
		onchange={(v) => go(v, jobPick)}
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
{#snippet jobPicker()}
	<Segmented
		name="training-job"
		legend="Job to show"
		options={SHEET_TRAINING_JOBS.map((j) => ({ value: j, label: TRAINING_INFO[j].job }))}
		bind:value={jobPick}
		onchange={(v) => go('board', v)}
	/>
{/snippet}

<div class="adm-viewpick">
	<Toolbar
		label="Training view"
		sheetTitle="Job to show"
		start={viewSwitch}
		search={pick.view === 'table' && data.training.length ? findSomeone : undefined}
		end={pick.view === 'board' && data.training.length ? jobPicker : undefined}
		active={pick.view === 'board' ? 1 : 0}
	/>
</div>

{#if pick.view === 'courses' && data.grid}
	<CoursesGrid grid={data.grid} />
{:else if pick.view === 'courses'}
	<!-- The grid is on its way (see the effect above): nothing else is drawn in its place. -->
{:else if data.training.length === 0}
	<EmptyState title="The Training tab is empty in the rota copy" icon="route">
		Add people to the Training tab of the Sheet to track who can do each job.
	</EmptyState>
{:else}
	<div class="stack">
		{#if pick.view === 'board'}
			<BoardBar
				label="{jobWord} training"
				value={trainedNow}
				max={shown.length || cards.length}
				unit="trained"
			/>
			<StageBoard
				tour="training-main"
				label="{jobWord} training"
				stages={TRAINING_STAGES}
				{cards}
				{canMove}
				{confirm}
				onshown={(all: Card[]) => (shown = all)}
				cardLabel={(c: Card) => c.name}
				cardmenu={(c: Card) =>
					c.rota
						? [
								[
									{
										label: 'Open',
										icon: 'arrow-right',
										href: `/admin/people/${encodeURIComponent(c.rota)}`
									},
									...linkGroup(`/admin/people/${encodeURIComponent(c.rota)}`)
								]
							]
						: []}
				onmove={(c: Card, to: string) => postMove('?/board', { name: c.name, job, to, sunday })}
			>
				{#snippet card(c: Card)}
					<TrainingCard
						name={c.name}
						rota={c.rota}
						job={jobWord}
						tone={TRAINING_INFO[job].tone as 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video'}
						done={c.done}
						total={c.stage === 'trained' && !c.done ? 0 : c.total}
					/>
				{/snippet}
			</StageBoard>
		{:else}
			<div class="dash">
				<div class="s-12 stack">
					<p class="adm-meta">
						Choose a level, then Save. Trained can do it alone; Training is learning.
					</p>

					<div data-tour="training-main">
						<DataTable {columns} rows={list} rowKey={(t) => t.name} caption="Training matrix">
							{#snippet cell(t, col)}
								{#if col.key === 'name'}
									{@const rota = data.profiles[t.name]}
									{#if rota}<a
											class="adm-rowname"
											href={`/admin/people/${encodeURIComponent(rota)}`}
										>
											{t.name}
										</a>{:else}<span class="adm-rowname">{t.name}</span>{/if}
									{#if t.note}<br /><span class="adm-meta">{t.note}</span>{/if}
								{:else}
									{@const j = col.key as Job}
									{@const key = cellKey.training(t.name, j)}
									<TrainingCell
										{edits}
										{key}
										server={t[j] ?? ''}
										label="{TRAINING_INFO[j].job}, {t.name}"
									>
										{#snippet edit()}
											<EditCell
												{edits}
												{key}
												server={t[j] ?? ''}
												action="?/training"
												label="{TRAINING_INFO[j].job}, {t.name}"
												fields={{ name: t.name, job: j }}
												{options}
												tone={lvl(edits.value(key, t[j] ?? ''))}
											/>
										{/snippet}
									</TrainingCell>
								{/if}
							{/snippet}
							{#snippet empty()}
								<EmptyState title="Nobody matches that" icon="user">
									Try part of a first name.
								</EmptyState>
							{/snippet}
						</DataTable>
					</div>
				</div>
				<KpiStrip
					class="s-12 s-first"
					label="Trained people by job"
					items={sheetJobs.map((j) => {
						const learning = count(j, 'Training');
						return {
							label: TRAINING_INFO[j].job,
							value: count(j, 'Trained'),
							hint: learning ? `Trained, ${learning} learning` : 'Trained'
						};
					})}
				/>
			</div>
		{/if}
	</div>
{/if}

{#if ask && toStage}
	<!-- The effect, not the mechanism: what the person becomes and that it only goes up. The
	     Sunday is a row; the date field under it is the way to change it. -->
	<ConfirmSheet
		bind:open={askOpen}
		title="Mark {firstName(ask.card.name)} as {toWord}?"
		body={boardMoveEffect({ person: ask.card.name, job: jobWord, to: toStage })}
		rows={[{ label: 'Sunday', value: sundayWords(sunday) }]}
		confirmLabel={boardConfirmLabel(toStage)}
		cancelLabel="Not now"
		onconfirm={() => answer(true)}
		oncancel={() => answer(false)}
	>
		<Field id="board-sunday" label="The Sunday it happened" type="date" bind:value={sunday} />
	</ConfirmSheet>
{/if}
