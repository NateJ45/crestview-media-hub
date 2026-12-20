<script lang="ts">
	// Levels: who can do which job, one row per person and a level for each job (Team training's
	// table view). A level is a quiet chip until pressed, then saved from the cell (TrainingCell
	// and EditCell: choose, then Save; Enter saves, Esc puts it back), through the page's
	// '?/training' action. Someone who may only read (`canEdit` false: the pastor) sees the same
	// levels as plain chips with no control. The search box is the page's Toolbar, so the text
	// arrives as `q`.
	// The leaders' stylesheet loads by itself only under /admin; the level boxes use it here too.
	import '../../../routes/(admin)/admin/admin.css';
	import { CellEdits } from '#lib/admin-cells.svelte.js';
	import { TRAINING_INFO, cellKey, sheetTrainingJobs, type TrainingJob } from '#lib/admin-info.js';
	import EditCell from '#lib/components/admin/EditCell.svelte';
	import TrainingCell from '#lib/components/admin/TrainingCell.svelte';
	import {
		Badge,
		DataTable,
		EmptyState,
		KpiStrip,
		StatusKey,
		TrainingChip
	} from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import { TRAINING_KEY } from '#lib/status-keys.js';

	type Row = { name: string; note?: string } & Partial<Record<TrainingJob, string>>;
	let {
		training,
		choices,
		profiles,
		trainingJobs,
		canEdit,
		q = ''
	}: {
		training: readonly Row[];
		/** The level words the Training tab offers. */
		choices: readonly string[];
		/** Training tab name -> rota name, so each name links to the person's profile. */
		profiles: Record<string, string>;
		/** Photo / Video, when the Training tab has those columns. */
		trainingJobs: readonly string[];
		canEdit: boolean;
		q?: string;
	} = $props();

	type Job = TrainingJob;
	// The four Sheet jobs, plus Photo and Video when the Sheet's Training tab has those columns.
	const sheetJobs = $derived(sheetTrainingJobs(trainingJobs));

	const edits = new CellEdits();
	const options = $derived(choices.map((c) => ({ value: c, label: c })));
	const count = (job: Job, level: string) => training.filter((t) => t[job] === level).length;
	const list = $derived(
		training.filter((t) => t.name.toLowerCase().includes(q.trim().toLowerCase()))
	);
	/** A class for the level, so Trained and Training read at a glance (words stay in the box). */
	const lvl = (v: string) =>
		v === 'Trained' ? 'lvl-trained' : v === 'Training' ? 'lvl-training' : '';
	const levelOf = (v: string | undefined) =>
		v === 'Trained' ? 'trained' : v === 'Training' ? 'learning' : 'none';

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
</script>

{#if training.length === 0}
	<EmptyState art="certificate" title="No training marks yet" icon="route">
		Everyone on the rota gets a row here when the hub tidies the rota on Monday.
	</EmptyState>
{:else}
	<div class="dash">
		<div class="s-12 stack">
			{#if edits.unsaved > 0}<div>
					<Badge tone="warn" dot>{edits.unsaved} not saved yet</Badge>
				</div>{/if}
			<StatusKey items={TRAINING_KEY} />

			<div data-tour="training-main">
				<DataTable {columns} rows={list} rowKey={(t) => t.name} caption="Training matrix">
					{#snippet cell(t, col)}
						{#if col.key === 'name'}
							{@const rota = profiles[t.name]}
							{#if rota}<a
									class="adm-rowname tap-hit"
									href={`/admin/people/${encodeURIComponent(rota)}`}
								>
									{t.name}
								</a>{:else}<span class="adm-rowname">{t.name}</span>{/if}
							{#if t.note}<br /><span class="adm-meta">{t.note}</span>{/if}
						{:else}
							{@const j = col.key as Job}
							{@const key = cellKey.training(t.name, j)}
							{#if canEdit}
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
							{:else}
								<TrainingChip level={levelOf(t[j])} />
							{/if}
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
