<script lang="ts">
	// Safeguarding training dates: per person a training name, the date done and the date it runs
	// out, nothing else. For leaders (the load checks safeguarding.manage). The words never say what
	// the church requires; the hub only keeps dates. The list comes first; "Add a date" is the
	// header's one action and opens the form in a sheet, so no field runs the width of the panel.
	import { enhance } from '$app/forms';
	import {
		Button,
		Chip,
		ChipRow,
		DataTable,
		EmptyState,
		Field,
		Hidden,
		ListRow,
		Sheet,
		Toolbar,
		type Column
	} from '#lib/components/ui/index.js';
	import { DUE_SOON_DAYS, type DateState } from '#lib/safeguarding.js';
	import AdminHeader from '../../AdminHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const f = $derived(form as { ok?: boolean; message?: string } | null);

	let person = $state('');
	let training = $state('');
	let doneOn = $state('');
	let expiresOn = $state('');
	let newTraining = $state('');
	let busy = $state('');
	let adding = $state(false);
	let managing = $state(false);
	let show = $state<'all' | 'renew' | 'current'>('all');
	let which = $state('');

	/** "2026-12-20" as "Dec 20, 2026", joined by no-break spaces so a narrow row never splits a date. */
	const day = (iso: string) =>
		new Date(`${iso}T00:00:00Z`)
			.toLocaleDateString('en-US', {
				month: 'short',
				day: 'numeric',
				year: 'numeric',
				timeZone: 'UTC'
			})
			.replaceAll(' ', ' ');
	type Row = (typeof data.dates)[number];
	const tone = (s: DateState) => (s === 'lapsed' ? 'warn' : s === 'soon' ? 'info' : 'ok');
	const attention = $derived(data.dates.filter((d) => d.state !== 'current').length);
	const shown = $derived(
		data.dates.filter(
			(d) =>
				(show === 'all' || (show === 'renew') === (d.state !== 'current')) &&
				(!which || d.trainingId === which)
		)
	);
	const stateChips = $derived([
		{ key: 'all' as const, label: 'All', count: data.dates.length },
		{ key: 'renew' as const, label: 'To renew', count: attention },
		{ key: 'current' as const, label: 'Up to date', count: data.dates.length - attention }
	]);
	const clearFilters = () => {
		show = 'all';
		which = '';
	};
	const columns: Column<Row>[] = [
		{ key: 'person', label: 'Person', type: 'person', role: 'primary', minWidth: '7rem' },
		{ key: 'training', label: 'Training', role: 'secondary', minWidth: '9rem' },
		{ key: 'doneOn', label: 'Done', value: (d) => day(d.doneOn), role: 'hide' },
		{
			key: 'expiresOn',
			label: 'Runs out',
			value: (d) => day(d.expiresOn),
			role: 'detail'
		},
		{
			key: 'words',
			label: 'State',
			type: 'chip',
			tone: (d) => tone(d.state),
			role: 'status',
			minWidth: '12rem'
		},
		{ key: 'act', label: 'Take off', type: 'actions' }
	];

	const done = (key: string, reset?: () => void) => () => {
		busy = key;
		return async ({
			update,
			result
		}: {
			update: () => Promise<void>;
			result: { type: string };
		}) => {
			await update();
			busy = '';
			if (result.type === 'success') reset?.();
		};
	};
</script>

<AdminHeader
	title="Safeguarding dates"
	lede="When each person did a training and when it runs out. The hub only keeps dates: the church's policy says what is needed."
	status={data.dates.length
		? `${data.dates.length} kept${attention ? `, ${attention} to renew` : ''}`
		: 'Nothing kept yet'}
>
	{#snippet actions()}
		<Button variant="secondary" icon="list" onclick={() => (managing = true)}>Trainings</Button>
		<Button icon="plus" onclick={() => (adding = true)}>Add a date</Button>
	{/snippet}
</AdminHeader>

<div class="stack">
	{#if f?.message && !adding && !managing}
		<p class="adm-muted" role="status" style="margin: 0">{f.message}</p>
	{/if}

	<DataTable
		{columns}
		rows={shown}
		rowKey={(d) => d.id}
		caption="Safeguarding training dates"
		phoneFacts={3}
	>
		{#snippet toolbar()}
			<Toolbar label="Filter the dates">
				{#snippet start()}
					<ChipRow label="Show">
						{#each stateChips as c (c.key)}
							<Chip
								label={c.label}
								count={c.count}
								selected={show === c.key}
								onclick={() => (show = c.key)}
							/>
						{/each}
					</ChipRow>
					{#if data.trainings.length > 1}
						<ChipRow label="Training">
							<Chip label="Any training" selected={which === ''} onclick={() => (which = '')} />
							{#each data.trainings as t (t.id)}
								<Chip
									label={t.name}
									selected={which === t.id}
									onclick={() => (which = which === t.id ? '' : t.id)}
								/>
							{/each}
						</ChipRow>
					{/if}
				{/snippet}
			</Toolbar>
		{/snippet}
		{#snippet actions(d)}
			<form method="POST" action="?/endDate" use:enhance={done(d.id)}>
				<Hidden fields={{ id: d.id }} />
				<Button type="submit" variant="quiet" size="sm" busy={busy === d.id}>Take off</Button>
			</form>
		{/snippet}
		{#snippet empty()}
			{#if data.dates.length}
				<EmptyState kind="filtered" onclear={clearFilters} />
			{:else}
				<EmptyState title="No dates kept yet" icon="shield">
					Add the first training date and it shows here with when it runs out.
					{#snippet action()}
						<Button icon="plus" onclick={() => (adding = true)}>Add a date</Button>
					{/snippet}
				</EmptyState>
			{/if}
		{/snippet}
	</DataTable>
	{#if data.dates.length}
		<p class="adm-muted" style="margin: 0">
			"Runs out soon" starts {DUE_SOON_DAYS} days ahead. Adding a newer date for the same training clears
			the old one from the Needs you list.
		</p>
	{/if}
</div>

<Sheet bind:open={managing} title="Trainings on the list" side="right" size="tall">
	<div class="stack">
		{#if f?.message && managing}
			<p class="adm-muted" role="status" style="margin: 0">{f.message}</p>
		{/if}
		{#if data.trainings.length}
			<ul class="ui-list">
				{#each data.trainings as t (t.id)}
					<ListRow title={t.name} size="dense">
						{#snippet trailing()}
							<form method="POST" action="?/endTraining" use:enhance={done(t.id)}>
								<Hidden fields={{ id: t.id }} />
								<Button type="submit" variant="quiet" size="sm" busy={busy === t.id}>
									Take off list
								</Button>
							</form>
						{/snippet}
					</ListRow>
				{/each}
			</ul>
		{:else}
			<EmptyState variant="line" title="No trainings on the list yet." />
		{/if}
		<form
			method="POST"
			action="?/addTraining"
			class="stack"
			use:enhance={done('train', () => (newTraining = ''))}
		>
			<Field label="Add a training" id="sg-new" name="name" bind:value={newTraining} max={60} />
			<div>
				<Button type="submit" variant="secondary" busy={busy === 'train'} busyLabel="Adding">
					Add to list
				</Button>
			</div>
		</form>
	</div>
</Sheet>

<Sheet bind:open={adding} title="Add a date" side="right" size="tall">
	<form
		id="sg-add"
		method="POST"
		action="?/addDate"
		class="stack"
		use:enhance={done('add', () => {
			person = training = doneOn = expiresOn = '';
			adding = false;
		})}
	>
		{#if f?.message && !f.ok}
			<p class="adm-muted" role="status" style="margin: 0">{f.message}</p>
		{/if}
		<Field
			type="select"
			label="Person"
			id="sg-person"
			name="person"
			bind:value={person}
			options={[
				{ value: '', label: 'Pick someone' },
				...data.people.map((p) => ({ value: p, label: p }))
			]}
		/>
		<Field
			type="select"
			label="Training"
			id="sg-training"
			name="training"
			bind:value={training}
			options={[
				{ value: '', label: 'Pick a training' },
				...data.trainings.map((t) => ({ value: t.id, label: t.name }))
			]}
		/>
		<Field type="date" label="Done on" id="sg-done" name="doneOn" bind:value={doneOn} />
		<Field
			type="date"
			label="Runs out on"
			id="sg-expires"
			name="expiresOn"
			bind:value={expiresOn}
		/>
	</form>
	{#snippet footer()}
		<Button type="submit" form="sg-add" full busy={busy === 'add'} busyLabel="Saving">
			Save date
		</Button>
	{/snippet}
</Sheet>
