<script lang="ts">
	import { TRAINING_INFO, TRAINING_JOBS, cellKey } from '#lib/admin-info.js';
	import { CellEdits } from '#lib/admin-cells.svelte.js';
	import { Badge, Card, EmptyState, StatTile } from '#lib/components/ui/index.js';
	import AdminHeader from '../AdminHeader.svelte';
	import EditCell from '../EditCell.svelte';
	import type { PageProps } from './$types';

	type Tone = 'sound' | 'pp' | 'stream' | 'cam';

	let { data }: PageProps = $props();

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
</script>

<AdminHeader>
	{#snippet meta()}
		{#if edits.unsaved > 0}<Badge tone="warn" dot>{edits.unsaved} not saved yet</Badge>{/if}
	{/snippet}
</AdminHeader>

<div class="adm-gap">
	<div class="grid-stats">
		{#each TRAINING_JOBS as j (j)}
			{@const learning = count(j, 'Training')}
			<StatTile
				label="Trained on {TRAINING_INFO[j].job}"
				value={count(j, 'Trained')}
				tone={TRAINING_INFO[j].tone as Tone}
				hint={learning ? `${learning} learning now` : 'Nobody learning now'}
			/>
		{/each}
	</div>

	{#if data.training.length === 0}
		<Card>
			<EmptyState title="The Training tab is empty in the rota copy" icon="route">
				Add people to the Training tab of the Sheet to track who can do each job.
			</EmptyState>
		</Card>
	{:else}
		<div>
			<div class="adm-toolbar">
				<input
					class="input adm-search"
					type="search"
					placeholder="Find a name"
					aria-label="Find a name"
					bind:value={q}
				/>
				<p class="adm-count legend">
					<span class="key trained">Trained</span> can do it alone.
					<span class="key training">Training</span> is learning with someone. Choose a level, then Save.
				</p>
			</div>
			{#if list.length === 0}
				<Card>
					<EmptyState title="Nobody matches that" icon="user">Try part of a first name.</EmptyState>
				</Card>
			{:else}
				<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
				<div class="adm-scroll box" tabindex="0" aria-label="Training matrix, scrolls sideways">
					<table class="adm-table matrix">
						<caption class="visually-hidden">Training matrix</caption>
						<thead>
							<tr>
								<th scope="col" class="pin">Name</th>
								{#each TRAINING_JOBS as j (j)}
									<th scope="col">
										<Badge tone={TRAINING_INFO[j].tone as Tone} dot>{TRAINING_INFO[j].job}</Badge>
									</th>
								{/each}
								<th scope="col">Note</th>
							</tr>
						</thead>
						<tbody>
							{#each list as t (t.name)}
								{@const rota = data.profiles[t.name]}
								<tr>
									<th scope="row" class="pin name">
										{#if rota}
											<a class="who" href={`/admin/people/${encodeURIComponent(rota)}`}>{t.name}</a>
										{:else}
											{t.name}
										{/if}
									</th>
									{#each TRAINING_JOBS as j (j)}
										{@const key = cellKey.training(t.name, j)}
										<td>
											<span class="cell-label">
												<Badge tone={TRAINING_INFO[j].tone as Tone} dot>
													{TRAINING_INFO[j].job}
												</Badge>
											</span>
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
										</td>
									{/each}
									<td class="note">
										{#if t.note}<span class="cell-label adm-meta">Note</span>{t.note}{/if}
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{/if}
		</div>
	{/if}
</div>

<style>
	.box {
		background: var(--sf);
		box-shadow: var(--e-1);
	}
	.legend {
		flex: 1 1 22rem;
		margin: 0;
	}
	.key {
		display: inline-block;
		padding: 0 var(--s-2);
		border-radius: var(--r-sm);
		font-weight: 700;
	}
	.key.trained {
		background: var(--okbg);
		color: var(--ok);
	}
	.key.training {
		background: var(--skybg);
		color: var(--acc);
	}
	.matrix td {
		min-width: 9.5rem;
	}
	.name {
		white-space: nowrap;
		font-weight: 700;
		vertical-align: middle;
	}
	.who {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		color: inherit;
		text-decoration: underline;
		text-decoration-color: var(--ln);
		text-underline-offset: 4px;
		transition: text-decoration-color var(--dur-1) var(--ease-out);
	}
	.who:hover {
		text-decoration-color: currentColor;
	}
	.note {
		color: var(--ink2);
		min-width: 12rem;
	}
	.cell-label {
		display: none;
	}
	@media (min-width: 1280px) {
		.box {
			max-height: calc(100dvh - 15rem);
			min-height: 20rem;
		}
	}
	@media (max-width: 1023px) {
		.box {
			overflow: visible;
			background: transparent;
			box-shadow: none;
			border-radius: 0;
		}
		.matrix,
		.matrix tbody,
		.matrix tr,
		.matrix th,
		.matrix td {
			display: block;
			min-width: 0;
			position: static;
			box-shadow: none;
		}
		.matrix thead {
			display: none;
		}
		.matrix tr {
			background: var(--sf);
			border-radius: var(--r-lg);
			box-shadow: var(--e-1);
			padding: var(--s-4);
			margin-bottom: var(--s-3);
		}
		.matrix th,
		.matrix td {
			border-top: 0;
			padding: var(--s-2) 0;
			background: transparent;
		}
		.name {
			font-size: var(--t-md);
		}
		.cell-label {
			display: block;
			margin-bottom: var(--s-1);
		}
		.note:empty {
			display: none;
		}
	}
	@media (min-width: 560px) and (max-width: 1023px) {
		.matrix tr {
			display: grid;
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 0 var(--s-4);
		}
		.name,
		.note {
			grid-column: 1 / -1;
		}
	}
</style>
