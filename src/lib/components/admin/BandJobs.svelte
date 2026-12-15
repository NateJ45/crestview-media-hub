<script lang="ts">
	// The Worship team's jobs on Rota setup > Jobs (DESIGN.md "Rota setup"): the band's seats. A row
	// opens one side sheet: the name and whether it leads, sings or plays. Never deleted: "Stop using"
	// folds it under "No longer used" (refused while someone holds that seat on a coming service).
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
		Sheet
	} from '#lib/components/ui/index.js';
	import Notice from '#lib/components/content/Notice.svelte';
	import type { BandJob } from '#lib/catalog.js';

	let {
		jobs,
		mine
	}: {
		/** Every Worship job in order, retired ones included. */
		jobs: BandJob[];
		mine: boolean;
	} = $props();

	const PARTS = [
		{ value: 'lead', label: 'Worship leader' },
		{ value: 'voice', label: 'Voice' },
		{ value: 'instrument', label: 'Instrument' }
	];
	const partWord = (p: string) => PARTS.find((x) => x.value === p)?.label ?? '';
	const inUse = $derived(jobs.filter((j) => !j.retired));
	const retired = $derived(jobs.filter((j) => j.retired));

	let shown = $state(false);
	let problem = $state<{ field?: string; message: string } | null>(null);
	let busy = $state(false);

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
	let moving = $state({ team: 'worship', key: '', op: 'up' });
	async function move(key: string, op: 'up' | 'down') {
		moving = { team: 'worship', key, op };
		await tick();
		mover?.requestSubmit();
	}
	const rowItems = (j: BandJob, i: number) => [
		{ label: 'Edit', onselect: () => edit(j) },
		...(i > 0 ? [{ label: 'Move up', onselect: () => move(j.key, 'up') }] : []),
		...(i < inUse.length - 1 ? [{ label: 'Move down', onselect: () => move(j.key, 'down') }] : [])
	];

	// One job's sheet: a new one, or a change. `version` is what was opened.
	let open = $state(false);
	let draft = $state({ key: '', version: 0, was: '', name: '', part: 'instrument' });
	let opened = $state('');
	let stopping = $state(false);
	const now = $derived(JSON.stringify([draft.name, draft.part]));
	function edit(j?: BandJob) {
		draft = {
			key: j?.key ?? '',
			version: j?.version ?? 0,
			was: j?.name ?? '',
			name: j?.name ?? '',
			part: j?.part ?? 'instrument'
		};
		opened = JSON.stringify([draft.name, draft.part]);
		problem = null;
		stopping = false;
		open = true;
	}
</script>

{#if problem && !open}
	<Notice bad>{problem.message}</Notice>
{/if}

<form method="POST" action="?/job" bind:this={mover} use:enhance={send(() => {})} hidden>
	<Hidden fields={moving} />
</form>

<SettingsGroup
	id="jobs-worship"
	title="Worship team"
	sem="by-job"
	state={String(inUse.length)}
	help="The band's seats. Say how many each service needs on the service's own sheet."
	pad="rows"
>
	{#snippet action()}
		{#if mine}
			<Button variant="secondary" size="sm" icon="plus" onclick={() => edit()}>Add a job</Button>
		{/if}
	{/snippet}
	<ul class="ui-list">
		{#each inUse as j, i (j.key)}
			<ListRow title={j.name} facts={[partWord(j.part)]} onclick={mine ? () => edit(j) : undefined}>
				{#snippet leading()}
					<IconTile icon="music" hue="purple" />
				{/snippet}
				{#snippet action()}
					{#if mine}
						<Menu icon="more" label="More for {j.name}" items={rowItems(j, i)} />
					{/if}
				{/snippet}
			</ListRow>
		{/each}
	</ul>
	{#if retired.length}
		<div class="old">
			<Button
				type="button"
				variant="secondary"
				size="sm"
				aria-expanded={shown}
				onclick={() => (shown = !shown)}
			>
				No longer used ({retired.length})
			</Button>
		</div>
		{#if shown}
			<ul class="ui-list" transition:expand>
				{#each retired as j (j.key)}
					<ListRow title={j.name}>
						{#snippet leading()}
							<IconTile icon="music" hue="purple" />
						{/snippet}
						{#snippet action()}
							{#if mine}
								<form method="POST" action="?/job" use:enhance={send(() => {})}>
									<Hidden fields={{ team: 'worship', key: j.key, op: 'restore', name: j.name }} />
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

<Sheet
	bind:open
	title={draft.key ? `Change ${draft.was}` : 'Add a job'}
	subtitle="Worship team"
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
	<form id="band-job-form" method="POST" action="?/job" use:enhance={send(() => (open = false))}>
		<Hidden
			fields={{
				team: 'worship',
				key: draft.key,
				version: String(draft.version),
				op: draft.key ? 'save' : 'add'
			}}
		/>
		{#if problem && !problem.field}<Notice bad>{problem.message}</Notice>{/if}
		<FieldGroup label="The job">
			<Field
				label="Name"
				id="band-job-name"
				name="name"
				maxlength={40}
				bind:value={draft.name}
				error={problem?.field === 'name' ? problem.message : null}
				hint={draft.key ? 'Past rotas show the new name too.' : 'Like Cello.'}
			/>
			<Field
				label="Part"
				id="band-job-part"
				name="part"
				type="select"
				options={PARTS}
				bind:value={draft.part}
				hint="The band needs someone to lead, a voice and a rhythm instrument."
			/>
		</FieldGroup>
	</form>
	{#if draft.key}
		<form method="POST" action="?/job" use:enhance={send(() => (open = false))}>
			<Hidden fields={{ team: 'worship', key: draft.key, op: 'retire', name: draft.was }} />
			{#if !stopping}
				<Button type="button" variant="secondary" onclick={() => (stopping = true)}>
					Stop using this job
				</Button>
				<p class="quiet">It leaves the pickers and can be brought back.</p>
			{:else}
				<div class="stop" transition:expand>
					<p>
						{draft.was} leaves the lists, and its empty seats leave the coming services. Past services
						keep it. If someone holds it on a coming service, clear that seat first.
					</p>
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
			form="band-job-form"
			disabled={!draft.name.trim() || now === opened}
			{busy}
			busyLabel="Saving"
			icon="check"
		>
			Save
		</Button>
	{/snippet}
</Sheet>

<style>
	.old {
		padding: var(--s-3) var(--card-pad, var(--s-4));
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
