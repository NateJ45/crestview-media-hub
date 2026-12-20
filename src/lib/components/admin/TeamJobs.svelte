<script lang="ts">
	// Each team's jobs (the job catalogue): name, how early they arrive, order. A row opens one
	// side sheet with one Save. A job is never deleted: "Stop using" folds it under "No longer
	// used" and its seats leave every later date (the six first jobs too); "Bring back" undoes it.
	// The six first jobs keep their whole-day rule; their colour and icon are picked like any job's.
	import { tick } from 'svelte';
	import { enhance } from '$app/forms';
	import { expand } from '#lib/motion.js';
	import {
		Button,
		Field,
		FieldGroup,
		Hidden,
		IconTile,
		ListRow,
		Menu,
		SettingsGroup,
		Sheet,
		Switch
	} from '#lib/components/ui/index.js';
	import Notice from '#lib/components/content/Notice.svelte';
	import JobMarksSheet from '#lib/components/admin/JobMarksSheet.svelte';
	import BandJobs from '#lib/components/admin/BandJobs.svelte';
	import {
		FIRST_JOB_STEM,
		HUE_WORDS,
		JOB_ICON_CHOICES,
		jobHues,
		onSundayRota,
		type Catalog,
		type Job,
		type JobHue,
		type JobIconName
	} from '#lib/catalog.js';

	/** A team key: AV, Creative, or a team added in the hub. */
	type Team = string;

	let {
		catalog,
		mine,
		added = [],
		only = false,
		flash,
		people,
		marks,
		upcoming = {}
	}: {
		catalog: Catalog;
		/** Which teams' lists this person may change. */
		mine: Record<'av' | 'creative' | 'worship', boolean>;
		/** The teams added in the hub whose lists this person changes, each with its own people. */
		added?: { team: string; name: string; people: string[]; unseen?: string[] }[];
		/** Draw only those: a leader of such a team and of nothing else. */
		only?: boolean;
		/** Full names of the people on rota, and each new job's marks by job key. */
		people: string[];
		marks: Record<string, Record<string, string>>;
		/** How many dates after today have someone on each job (asked before it is stopped). */
		upcoming?: Record<string, number>;
		flash: { ok?: boolean; message?: string } | null;
	} = $props();

	const titleOf = (team: Team) =>
		team === 'av'
			? 'AV Team'
			: team === 'creative'
				? 'Creative'
				: (added.find((t) => t.team === team)?.name ?? '');
	const mayEdit = (team: Team) =>
		team === 'av' || team === 'creative' ? mine[team] : added.some((t) => t.team === team);
	const unseenOf = (team: Team) => added.find((t) => t.team === team)?.unseen ?? [];
	const peopleOf = (team: Team) => added.find((t) => t.team === team)?.people ?? people;
	const ICON_WORDS: Record<JobIconName, string> = {
		mic: 'Microphone',
		slides: 'Slides',
		live: 'Broadcast',
		camera: 'Camera',
		image: 'Picture',
		video: 'Video',
		sliders: 'Sliders',
		music: 'Music'
	};
	const MINUTES = [0, 15, 30, 45, 60, 75, 90];

	// Your own team first.
	const bandFirst = $derived(mine.worship && !mine.av && !mine.creative);
	const teams = $derived([
		...(only
			? []
			: (['av', 'creative'] as const).toSorted((a, b) => Number(mine[b]) - Number(mine[a]))),
		...added.map((t) => t.team)
	]);
	const inUse = (team: Team) => catalog.jobs.filter((j) => j.team === team && !j.retired);
	const retired = (team: Team) => catalog.jobs.filter((j) => j.team === team && j.retired);
	const early = (m: number) => (m ? `${m} min early` : 'At the start');
	/** How many people can do a job added in the hub (the six first jobs are on the training board). */
	const able = (j: Job) => {
		if (onSundayRota(j.key) || !mayEdit(j.team)) return '';
		const n = Object.values(marks[j.key] ?? {}).filter((m) => m === 'Trained').length;
		return n ? `${n} trained` : 'Nobody trained';
	};
	const about = (j: Job) =>
		[able(j), early(j.arriveMinutes), j.dayWide && 'All day'].filter(Boolean);
	// A first job picks a palette colour by name, and says which other jobs wear it now. A job
	// added in the hub takes a first job's colour family and follows it if that job's colour moves.
	const hueWords = (team: string, hue: JobHue) => {
		if (fixed) {
			const also = catalog.jobs.filter(
				(j) => j.team === team && j.key !== draft.key && !j.retired && j.hue === hue
			);
			return also.length
				? `${HUE_WORDS[hue]}, also ${also.map((j) => j.name).join(', ')}`
				: HUE_WORDS[hue];
		}
		const first = catalog.jobs.find((j) => j.team === team && FIRST_JOB_STEM[j.key] === hue);
		return first ? `Same colour as ${first.name}` : HUE_WORDS[hue];
	};

	let shown = $state<Record<Team, boolean>>({});
	let problem = $state<{ field?: string; message: string } | null>(null);
	let busy = $state(false);
	const err = (f: string) => (problem?.field === f ? problem.message : null);

	function send(done: () => void) {
		return () => {
			busy = true;
			problem = null;
			return async ({
				update,
				result
			}: {
				update: (o: { reset: boolean }) => Promise<void>;
				result: { type: string; data?: unknown };
			}) => {
				await update({ reset: false });
				if (result.type === 'success') done();
				if (result.type === 'failure') {
					const d = result.data as { field?: string; message?: string };
					problem = { field: d.field, message: d.message ?? 'Could not save.' };
				}
				busy = false;
			};
		};
	}

	// Moving a job posts through one hidden form, so the row keeps a single button.
	let mover = $state<HTMLFormElement>();
	let moving = $state({ team: 'av' as Team, key: '', op: 'up' });
	async function move(team: Team, key: string, op: 'up' | 'down') {
		moving = { team, key, op };
		await tick();
		mover?.requestSubmit();
	}
	const rowItems = (team: Team, j: Job, i: number) => [
		{ label: 'Edit', onselect: () => edit(team, j) },
		// The six rota jobs are marked on the training board.
		...(onSundayRota(j.key)
			? []
			: [
					{
						label: 'Who can do it',
						onselect: () => {
							marking = j;
							markOpen = true;
						}
					}
				]),
		...(i > 0 ? [{ label: 'Move up', onselect: () => move(team, j.key, 'up') }] : []),
		...(i < inUse(team).length - 1
			? [{ label: 'Move down', onselect: () => move(team, j.key, 'down') }]
			: [])
	];

	let marking = $state<Job | null>(null);
	let markOpen = $state(false);

	// One job's sheet: a new one, or a change. `version` is what was opened.
	let open = $state(false);
	let draft = $state({
		key: '',
		team: 'av' as Team,
		version: 0,
		was: '',
		name: '',
		hue: 'sound' as JobHue,
		icon: 'sliders' as JobIconName,
		arrive: '30',
		dayWide: false
	});
	let opened = $state('');
	/** The second step of "Stop using this job": what happens, then the button that does it. */
	let stopping = $state(false);
	const busyDates = (key: string) => upcoming[key] ?? 0;
	const now = $derived(
		JSON.stringify([draft.name, draft.arrive, draft.hue, draft.icon, draft.dayWide])
	);
	const fixed = $derived(Boolean(draft.key) && onSundayRota(draft.key));
	function edit(team: Team, j?: Job) {
		draft = {
			key: j?.key ?? '',
			team,
			version: j?.version ?? 0,
			was: j?.name ?? '',
			name: j?.name ?? '',
			hue: j?.hue ?? jobHues(team)[0],
			icon: j?.icon ?? 'sliders',
			arrive: String(j?.arriveMinutes ?? 30),
			dayWide: j?.dayWide ?? false
		};
		opened = JSON.stringify([draft.name, draft.arrive, draft.hue, draft.icon, draft.dayWide]);
		problem = null;
		stopping = false;
		open = true;
	}
	const minutes = $derived(
		[...new Set([...MINUTES, Number(draft.arrive)])]
			.sort((a, b) => a - b)
			.map((m) => ({ value: String(m), label: m ? `${m} minutes early` : 'At the start' }))
	);
</script>

{#if flash?.message && !open}
	<Notice bad={!flash.ok}>{flash.message}</Notice>
{/if}

<form method="POST" action="?/job" bind:this={mover} use:enhance={send(() => {})} hidden>
	<Hidden fields={moving} />
</form>

<div class="dash">
	{#if bandFirst}
		<div class="s-6 m-12"><BandJobs jobs={catalog.bandJobs ?? []} mine={mine.worship} /></div>
	{/if}
	{#each teams as team (team)}
		<div class="s-6 m-12">
			<SettingsGroup
				id="jobs-{team}"
				title={titleOf(team)}
				sem="by-job"
				state={String(inUse(team).length)}
				pad="rows"
			>
				<ul class="ui-list">
					{#each inUse(team) as j, i (j.key)}
						<ListRow
							title={j.name}
							facts={about(j)}
							metaLines="all"
							onclick={mayEdit(team) ? () => edit(team, j) : undefined}
						>
							{#snippet leading()}
								<IconTile icon={j.icon} hue={j.hue} />
							{/snippet}
							{#snippet action()}
								{#if mayEdit(team)}
									<Menu icon="more" label="More for {j.name}" items={rowItems(team, j, i)} />
								{/if}
							{/snippet}
						</ListRow>
					{/each}
				</ul>
				{#if unseenOf(team).length}
					<p class="none">
						Not in the lists yet: {unseenOf(team).join(', ')}. The Roster has no email for them, so
						they cannot sign in to see a date. An admin can add one.
					</p>
				{/if}
				{#if !inUse(team).length}
					<p class="none">No jobs yet. Add the first, like Door or Coffee.</p>
				{/if}
				{#if mayEdit(team) || retired(team).length}
					<!-- "Add" sits under the list it adds to. -->
					<div class="foot">
						{#if mayEdit(team)}
							<Button variant="secondary" size="sm" icon="plus" onclick={() => edit(team)}>
								Add a job
							</Button>
						{/if}
						{#if retired(team).length}
							<Button
								type="button"
								variant="quiet"
								size="sm"
								aria-expanded={shown[team] ?? false}
								onclick={() => (shown[team] = !shown[team])}
							>
								No longer used ({retired(team).length})
							</Button>
						{/if}
						{#if added.some((t) => t.team === team) && inUse(team).length}
							<Button href="/my/schedule?view=weeks" variant="quiet" size="sm" icon="calendar">
								Who's on
							</Button>
						{/if}
					</div>
					{#if shown[team]}
						<ul class="ui-list" transition:expand>
							{#each retired(team) as j (j.key)}
								<ListRow title={j.name}>
									{#snippet leading()}
										<IconTile icon={j.icon} hue={j.hue} />
									{/snippet}
									{#snippet action()}
										{#if mayEdit(team)}
											<form method="POST" action="?/job" use:enhance={send(() => {})}>
												<Hidden fields={{ team, key: j.key, op: 'restore', name: j.name }} />
												<Button type="submit" variant="secondary" size="sm" disabled={busy}>
													Bring back
												</Button>
											</form>
										{/if}
									{/snippet}
								</ListRow>
							{/each}
						</ul>
					{/if}
				{/if}
			</SettingsGroup>
		</div>
	{/each}
	{#if !bandFirst && !only}
		<div class="s-6 m-12"><BandJobs jobs={catalog.bandJobs ?? []} mine={mine.worship} /></div>
	{/if}
</div>

<Sheet
	bind:open
	title={draft.key ? `Change ${draft.was}` : 'Add a job'}
	subtitle={titleOf(draft.team)}
	side="right"
	size="tall"
	dirty={now !== opened}
	note={busy
		? 'Saving'
		: !draft.name.trim()
			? 'Give it a name.'
			: now === opened
				? 'Change something first.'
				: 'Nobody is emailed.'}
>
	<form id="job-form" method="POST" action="?/job" use:enhance={send(() => (open = false))}>
		<Hidden
			fields={{
				team: draft.team,
				key: draft.key,
				version: String(draft.version),
				op: draft.key ? 'save' : 'add'
			}}
		/>
		{#if problem && !problem.field}<Notice bad>{problem.message}</Notice>{/if}
		<FieldGroup label="The job">
			<Field
				label="Name"
				id="job-name"
				name="name"
				maxlength={24}
				bind:value={draft.name}
				error={err('name')}
				hint={draft.key ? 'Past rotas show the new name too.' : 'Like Projector.'}
			/>
			<Field
				label="Arrives"
				id="job-arrive"
				name="arrive"
				type="select"
				options={minutes}
				bind:value={draft.arrive}
				hint="A checklist's own time still wins."
			/>
			<Field
				label="Colour"
				id="job-hue"
				name="hue"
				type="select"
				options={jobHues(draft.team).map((h) => ({
					value: h,
					label: hueWords(draft.team, h)
				}))}
				bind:value={draft.hue}
			/>
			<Field
				label="Icon"
				id="job-icon"
				name="icon"
				type="select"
				options={JOB_ICON_CHOICES.map((i) => ({ value: i, label: ICON_WORDS[i] }))}
				bind:value={draft.icon}
			/>
			{#if !fixed}
				<div class="row">
					<span>One person for the whole day</span>
					<Switch
						box
						name="dayWide"
						label="One person for the whole day"
						bind:checked={draft.dayWide}
					/>
				</div>
			{/if}
			<!-- A first job's preview shows the palette colour itself (true-hues), not what its
				     stem shows now. -->
			<div class="row" class:true-hues={fixed}>
				<span>How it looks</span>
				<IconTile icon={draft.icon} hue={draft.hue} />
			</div>
		</FieldGroup>
	</form>
	{#if draft.key}
		<form method="POST" action="?/job" use:enhance={send(() => (open = false))}>
			<Hidden fields={{ team: draft.team, key: draft.key, op: 'retire', name: draft.was }} />
			{#if !stopping}
				<Button type="button" variant="secondary" onclick={() => (stopping = true)}>
					Stop using this job
				</Button>
				<p class="quiet">It leaves the lists and the rota, and can be brought back.</p>
			{:else}
				<div class="stop" transition:expand>
					<p>
						{#if added.some((t) => t.team === draft.team)}
							From tomorrow {draft.was} leaves your team's list, its coming dates and the event pickers.
							Past dates keep it.
						{:else}
							From tomorrow {draft.was} leaves every Sunday and special on the rota, the pickers, open
							places, emails, the public pages and the Academy's paths. Past dates keep it as it was.
						{/if}
					</p>
					{#if busyDates(draft.key)}
						<p>
							{busyDates(draft.key)} upcoming {busyDates(draft.key) === 1
								? 'date has'
								: 'dates have'}
							someone on it. The hub tells them they are off those dates.
						</p>
					{/if}
					<p class="quiet">"Bring back" puts it back, with the same people.</p>
					<div class="stop-actions">
						<Button type="button" variant="secondary" onclick={() => (stopping = false)}>
							Keep it
						</Button>
						<Button type="submit" variant="secondary" disabled={busy}>Stop using it</Button>
					</div>
				</div>
			{/if}
		</form>
	{/if}
	{#snippet footer()}
		<Button type="button" variant="secondary" onclick={() => (open = false)}>Cancel</Button>
		<Button
			type="submit"
			form="job-form"
			disabled={!draft.name.trim() || now === opened}
			{busy}
			busyLabel="Saving"
			icon="check"
		>
			Save
		</Button>
	{/snippet}
</Sheet>

<JobMarksSheet
	bind:open={markOpen}
	job={marking}
	people={peopleOf(marking?.team ?? '')}
	none={added.some((t) => t.team === marking?.team)
		? 'Nobody on this team is on the Roster yet. Add people on Your team first.'
		: undefined}
	marks={marks[marking?.key ?? ''] ?? {}}
/>

<style>
	.foot {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		padding: var(--s-3) var(--card-pad, var(--s-4));
	}
	.none {
		margin: 0;
		padding: var(--s-4) var(--card-pad, var(--s-4)) 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		min-height: var(--icon-btn);
	}
	.quiet {
		margin: var(--s-2) 0 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.stop p {
		margin: 0 0 var(--s-2);
	}
	.stop-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin-top: var(--s-3);
	}
</style>
