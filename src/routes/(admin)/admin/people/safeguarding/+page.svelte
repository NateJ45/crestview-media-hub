<script lang="ts">
	// Safeguarding training dates: per person a training name, the date done and the date it runs
	// out, nothing else. For leaders (the load checks safeguarding.manage). The words never say what
	// the church requires; the hub only keeps dates. The list comes first; "Add a date" is the
	// header's one action and opens the form in a sheet, so no field runs the width of the panel.
	import { enhance } from '$app/forms';
	import {
		Badge,
		Button,
		Card,
		EmptyState,
		Field,
		Hidden,
		ListRow,
		Sheet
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

	/** "2026-12-20" as "20 Dec 2026", joined by no-break spaces so a narrow row never splits a date. */
	const day = (iso: string) =>
		new Date(`${iso}T00:00:00Z`)
			.toLocaleDateString('en-GB', {
				day: 'numeric',
				month: 'short',
				year: 'numeric',
				timeZone: 'UTC'
			})
			.replaceAll(' ', ' ');
	const tone = (s: DateState) => (s === 'lapsed' ? 'warn' : s === 'soon' ? 'info' : 'ok');
	const attention = $derived(data.dates.filter((d) => d.state !== 'current').length);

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
		<Button icon="plus" onclick={() => (adding = true)}>Add a date</Button>
	{/snippet}
</AdminHeader>

<div class="stack">
	{#if f?.message && !adding}
		<p class="adm-muted" role="status" style="margin: 0">{f.message}</p>
	{/if}

	<Card
		sem="under-18"
		title="Dates kept"
		figure={data.dates.length || undefined}
		pad={data.dates.length ? 'flush' : 'line'}
	>
		{#if data.dates.length}
			<ul class="ui-list">
				{#each data.dates as d (d.id)}
					<ListRow
						title={d.person}
						facts={[d.training, `Runs out ${day(d.expiresOn)}`, `Done ${day(d.doneOn)}`]}
						metaLines={2}
					>
						{#snippet trailing()}
							<Badge tone={tone(d.state)}>{d.words}</Badge>
							<form method="POST" action="?/endDate" use:enhance={done(d.id)}>
								<Hidden fields={{ id: d.id }} />
								<Button type="submit" variant="quiet" size="sm" busy={busy === d.id}>
									Take off
								</Button>
							</form>
						{/snippet}
					</ListRow>
				{/each}
			</ul>
			<p class="adm-muted" style="padding: var(--s-3) var(--gutter); margin: 0">
				"Runs out soon" starts {DUE_SOON_DAYS} days ahead. Adding a newer date for the same training clears
				the old one from the Needs you list.
			</p>
		{:else}
			<EmptyState variant="line" title="No dates kept yet. Add the first with Add a date." />
		{/if}
	</Card>

	<Card sem="under-18" title="Trainings on the list" pad="md">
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
		<form
			method="POST"
			action="?/addTraining"
			class="stack measure"
			use:enhance={done('train', () => (newTraining = ''))}
		>
			<Field label="Add a training" id="sg-new" name="name" bind:value={newTraining} max={60} />
			<div>
				<Button type="submit" variant="secondary" busy={busy === 'train'} busyLabel="Adding">
					Add to list
				</Button>
			</div>
		</form>
	</Card>
</div>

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
