<script lang="ts">
	// Training: who can do which job, one row per person, a level for each job that is saved
	// from the row (EditCell: choose, then Save; Enter saves, Esc puts it back).
	import { TRAINING_INFO, TRAINING_JOBS, cellKey } from '#lib/admin-info.js';
	import { CellEdits } from '#lib/admin-cells.svelte.js';
	import {
		Badge,
		DataTable,
		EmptyState,
		Field,
		KpiStrip,
		Toolbar
	} from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import AdminHeader from '../AdminHeader.svelte';
	import EditCell from '../EditCell.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	type Row = (typeof data.training)[number];

	const edits = new CellEdits();
	let q = $state('');
	const options = $derived(data.choices.map((c) => ({ value: c, label: c })));
	const count = (job: (typeof TRAINING_JOBS)[number], level: string) =>
		data.training.filter((t) => t[job] === level).length;
	const list = $derived(
		data.training.filter((t) => t.name.toLowerCase().includes(q.trim().toLowerCase()))
	);
	/** A class for the level, so Trained and Training read at a glance (words stay in the box). */
	const lvl = (v: string) =>
		v === 'Trained' ? 'lvl-trained' : v === 'Training' ? 'lvl-training' : '';

	const columns: Column<Row>[] = [
		{ key: 'name', label: 'Name', type: 'custom' },
		...TRAINING_JOBS.map((job): Column<Row> => ({
			key: job,
			label: TRAINING_INFO[job].job,
			type: 'custom'
		}))
	];
</script>

<AdminHeader>
	{#snippet meta()}
		{#if edits.unsaved > 0}<Badge tone="warn" dot>{edits.unsaved} not saved yet</Badge>{/if}
	{/snippet}
</AdminHeader>

{#if data.training.length === 0}
	<EmptyState title="The Training tab is empty in the rota copy" icon="route">
		Add people to the Training tab of the Sheet to track who can do each job.
	</EmptyState>
{:else}
	<div class="stack">
		<KpiStrip
			label="Trained people by job"
			items={TRAINING_JOBS.map((j) => {
				const learning = count(j, 'Training');
				return {
					label: `Trained on ${TRAINING_INFO[j].job}`,
					value: count(j, 'Trained'),
					hint: learning ? `${learning} learning now` : 'Nobody learning now'
				};
			})}
		/>
		<Toolbar label="Find someone">
			{#snippet search()}
				<Field id="training-q" label="Find a name" type="search" bind:value={q} />
			{/snippet}
			{#snippet end()}
				<p class="adm-meta">
					Choose a level, then Save. Trained can do it alone; Training is learning.
				</p>
			{/snippet}
		</Toolbar>

		<div class="adm-grid">
			<DataTable {columns} rows={list} rowKey={(t) => t.name} caption="Training matrix">
				{#snippet cell(t, col)}
					{#if col.key === 'name'}
						{@const rota = data.profiles[t.name]}
						<strong>
							{#if rota}<a href={`/admin/people/${encodeURIComponent(rota)}`}>
									{t.name}
								</a>{:else}{t.name}{/if}
						</strong>
						{#if t.note}<br /><span class="adm-meta">{t.note}</span>{/if}
					{:else}
						{@const j = col.key as (typeof TRAINING_JOBS)[number]}
						{@const key = cellKey.training(t.name, j)}
						<EditCell
							{edits}
							{key}
							server={t[j]}
							action="?/training"
							label="{TRAINING_INFO[j].job}, {t.name}"
							fields={{ name: t.name, job: j }}
							{options}
							tone={lvl(edits.value(key, t[j]))}
						/>
					{/if}
				{/snippet}
				{#snippet empty()}
					<EmptyState title="Nobody matches that" icon="user">Try part of a first name.</EmptyState>
				{/snippet}
			</DataTable>
		</div>
	</div>
{/if}
