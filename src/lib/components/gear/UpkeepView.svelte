<script lang="ts">
	// Gear upkeep (docs/DESIGN.md "Upkeep"): the recurring jobs on gear and rooms as ONE table,
	// soonest first: the job and where, its rule as a plain sentence ("Every 4 weeks"), who
	// usually does it, when it was last done and when it is next due, with a quick Done in the
	// row. Three chips narrow it (All, Due now, Coming up). A row opens the job beside the list
	// (a bottom sheet on a phone): how to do it, its guide, the last few Dones, and Done with an
	// optional note. Leaders add, edit and archive from there. Due is neutral; "Overdue" is
	// amber words, never red (Gear rule).
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import Notice from '#lib/components/content/Notice.svelte';
	import GearTabs from '#lib/components/gear/GearTabs.svelte';
	import UpkeepForm from '#lib/components/gear/UpkeepForm.svelte';
	import {
		Button,
		Chip,
		ChipRow,
		DataTable,
		DetailPanel,
		EmptyState,
		Field,
		PageHeader,
		Sheet,
		StatusChip
	} from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/data-table.js';
	import { everyWords, upkeepState, upkeepWords, type UpkeepProblems } from '#lib/gear-upkeep.js';
	import { expand } from '#lib/motion.js';
	import { menuAction } from '#lib/forms/enhance.js';
	import type { ActionData, PageProps } from '../../../routes/(team)/my/gear/upkeep/$types';

	let { data, form }: Pick<PageProps, 'data' | 'form'> = $props();
	type Job = (typeof data.jobs)[number];

	// "30 Oct" for a stored YYYY-MM-DD (noon, so no time zone can move the day).
	const shortDate = (iso: string) =>
		new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { day: 'numeric', month: 'short' });

	type Show = '' | 'due' | 'soon';
	let show = $state<Show>('');
	let adding = $state(false);
	let openId = $state<string | null>(null);
	let editing = $state(false);
	let note = $state('');
	let busyId = $state<string | null>(null);

	const stateOf = (j: Job) => upkeepState(j.nextDue, data.today);
	const isDue = (j: Job) => stateOf(j) === 'due' || stateOf(j) === 'overdue';
	const dueCount = $derived(data.jobs.filter(isDue).length);
	const soonCount = $derived(data.jobs.filter((j) => stateOf(j) === 'soon').length);
	const shown = $derived(
		data.jobs
			.filter((j) => (show === 'due' ? isDue(j) : show === 'soon' ? stateOf(j) === 'soon' : true))
			.sort((a, b) => a.nextDue.localeCompare(b.nextDue))
	);
	const current = $derived(data.jobs.find((j) => j.id === openId) ?? null);

	const problems = $derived(
		((form as (ActionData & { problems?: UpkeepProblems; editing?: string }) | null)?.problems ??
			{}) as UpkeepProblems
	);
	const formEditing = $derived((form as { editing?: string } | null)?.editing ?? '');
	const message = $derived((form as { message?: string } | null)?.message ?? '');
	const where = (j: Job) => j.gearName || j.room || 'Whole room';
	const lastWords = (j: Job) =>
		j.lastDone ? `${shortDate(j.lastDone)}${j.lastDoneBy ? ` by ${j.lastDoneBy}` : ''}` : '';
	const tone = (j: Job) =>
		stateOf(j) === 'overdue' ? 'warn' : stateOf(j) === 'later' ? 'neutral' : 'info';

	function openJob(j: Job) {
		openId = j.id;
		editing = false;
		note = '';
	}

	const columns: Column<Job>[] = [
		{
			key: 'what',
			label: 'Job',
			type: 'custom',
			role: 'primary',
			minWidth: '14rem',
			value: (j) => j.what
		},
		{ key: 'where', label: 'Where', role: 'secondary', wideOnly: true, value: where },
		{
			key: 'rule',
			label: 'How often',
			role: 'meta',
			minWidth: '10.5rem',
			value: (j) => everyWords(j.everyN, j.everyUnit)
		},
		{ key: 'role', label: 'Usually', role: 'hide', wideOnly: true },
		{
			key: 'last',
			label: 'Last done',
			role: 'hide',
			wideOnly: true,
			minWidth: '9.5rem',
			value: lastWords
		},
		{
			key: 'next',
			label: 'Next due',
			type: 'chip',
			role: 'status',
			minWidth: '13.5rem',
			value: (j) => upkeepWords(j.nextDue, data.today),
			tone
		},
		{ key: 'done', label: 'Mark done', type: 'actions', phoneHide: () => true }
	];
</script>

<svelte:head><title>Gear upkeep · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap page-col" class:fill={data.jobs.length === 0}>
	<PageHeader
		title="Gear"
		status={dueCount
			? `${dueCount} due now · ${data.jobs.length} ${data.jobs.length === 1 ? 'job' : 'jobs'}`
			: `${data.jobs.length} ${data.jobs.length === 1 ? 'job' : 'jobs'}, all up to date`}
		lede="The regular jobs that keep the booths working."
		primary={data.manage
			? { label: 'Add a job', icon: 'plus', onclick: () => (adding = true) }
			: undefined}
	/>
	<GearTabs current="/my/gear/upkeep" />

	{#if message}<Notice>{message}</Notice>{/if}

	{#if data.jobs.length === 0}
		<div class="blank">
			<EmptyState title="No regular jobs yet" icon="wrench">
				{data.manage
					? 'Add the jobs that come round, like fresh microphone batteries or a firmware check. Each one gets a rule and shows here when it is due.'
					: 'A leader adds the jobs that come round, like fresh microphone batteries. They show here when they are due.'}
				{#snippet action()}
					{#if data.manage}
						<Button icon="plus" onclick={() => (adding = true)}>Add a job</Button>
					{/if}
				{/snippet}
			</EmptyState>
		</div>
	{:else}
		<DataTable
			{columns}
			rows={shown}
			rowKey={(j) => j.id}
			caption="Upkeep jobs"
			onrowclick={openJob}
			rowmenu={(j) => [
				[
					{
						label: 'Done',
						icon: 'check',
						onselect: () => menuAction('?/done', { id: j.id, expected: j.nextDue, note: '' })
					}
				]
			]}
		>
			{#snippet toolbar()}
				<ChipRow label="Which jobs to show">
					<Chip
						label="All"
						count={data.jobs.length}
						selected={show === ''}
						onclick={() => (show = '')}
					/>
					<Chip
						label="Due now"
						icon="wrench"
						count={dueCount}
						selected={show === 'due'}
						onclick={() => (show = show === 'due' ? '' : 'due')}
					/>
					<Chip
						label="Coming up"
						icon="clock"
						count={soonCount}
						selected={show === 'soon'}
						onclick={() => (show = show === 'soon' ? '' : 'soon')}
					/>
				</ChipRow>
			{/snippet}
			{#snippet cell(j, col)}
				{#if col.key === 'what'}
					<span class="job">
						<span class="what">{j.what}</span>
						<!-- Tablet and small laptop: Where folds in here (its column is wide only). -->
						<span class="sub">{where(j)}</span>
					</span>
				{/if}
			{/snippet}
			{#snippet actions(j)}
				<form
					method="POST"
					action="?/done"
					use:enhance={() => {
						busyId = j.id;
						return async ({ update }) => {
							await update({ reset: false });
							busyId = null;
						};
					}}
				>
					<input type="hidden" name="id" value={j.id} />
					<input type="hidden" name="expected" value={j.nextDue} />
					<input type="hidden" name="note" value="" />
					<Button
						type="submit"
						variant="secondary"
						size="sm"
						icon="check"
						busy={busyId === j.id}
						busyLabel="Saving"
						aria-label="Done: {j.what}"
					>
						Done
					</Button>
				</form>
			{/snippet}
			{#snippet empty()}
				<EmptyState
					kind="done"
					icon="check"
					title={show === 'due' ? 'Nothing is due now' : 'Nothing is coming up'}
				>
					{show === 'due' ? 'Every job is up to date.' : 'No job falls due in the next two weeks.'}
				</EmptyState>
			{/snippet}
		</DataTable>
	{/if}
</div>

<DetailPanel
	bind:open={
		() => !!current,
		(v) => {
			if (!v) openId = null;
		}
	}
	title={current?.what ?? ''}
>
	{#if current}
		{@const j = current}
		<div class="detail">
			<p class="state">
				<StatusChip label={upkeepWords(j.nextDue, data.today)} tone={tone(j)} />
			</p>
			<dl class="facts">
				<div>
					<dt>Where</dt>
					<dd>
						{#if j.gearId}<a href="/g/{j.gearId}">{where(j)}</a>{:else}{where(j)}{/if}
					</dd>
				</div>
				<div>
					<dt>How often</dt>
					<dd>{everyWords(j.everyN, j.everyUnit)}</dd>
				</div>
				{#if j.role}
					<div>
						<dt>Usually</dt>
						<dd>{j.role}</dd>
					</div>
				{/if}
				<div>
					<dt>Last done</dt>
					<dd>{lastWords(j) || 'Not done yet'}</dd>
				</div>
			</dl>

			{#if j.howto || (j.guide && j.guideTitle)}
				<section>
					<h3>How to do it</h3>
					{#if j.howto}<p class="how">{j.howto}</p>{/if}
					{#if j.guide && j.guideTitle}
						<p><a href="/wiki/{j.guide}">{j.guideTitle}</a></p>
					{/if}
				</section>
			{/if}

			{#if j.log.length}
				<section>
					<h3>Last times</h3>
					<ul class="log">
						{#each j.log as l, i (i)}
							<li>
								{shortDate(l.doneOn)}{l.by ? `, ${l.by}` : ''}{l.note ? `: ${l.note}` : ''}
							</li>
						{/each}
					</ul>
				</section>
			{/if}

			{#if data.manage}
				<section class="lead">
					<div class="leadrow">
						<Button variant="secondary" size="sm" icon="edit" onclick={() => (editing = !editing)}>
							{editing ? 'Close the form' : 'Edit this job'}
						</Button>
						<form
							method="POST"
							action="?/archive"
							use:enhance={() =>
								async ({ update }) => {
									await update();
									openId = null;
								}}
						>
							<input type="hidden" name="id" value={j.id} />
							<Button type="submit" variant="quiet" size="sm">Archive</Button>
						</form>
					</div>
					{#if editing}
						<div transition:expand>
							{#key j.id}
								<UpkeepForm
									job={j}
									items={data.items}
									guides={data.guides}
									problems={formEditing === j.id ? problems : {}}
									oncancel={() => (editing = false)}
									onsaved={() => (editing = false)}
								/>
							{/key}
						</div>
					{/if}
				</section>
			{/if}
		</div>
	{/if}
	{#snippet footer()}
		{#if current}
			<form
				method="POST"
				action="?/done"
				class="done"
				use:enhance={() => {
					busyId = current.id;
					return async ({ update }) => {
						await update({ reset: false });
						busyId = null;
						note = '';
						openId = null;
						await invalidateAll();
					};
				}}
			>
				<input type="hidden" name="id" value={current.id} />
				<input type="hidden" name="expected" value={current.nextDue} />
				<Field
					label="Note"
					id="upkeep-note"
					name="note"
					bind:value={note}
					max={200}
					optional
					hideLabel
					placeholder="Add a note (optional)"
				/>
				<Button type="submit" icon="check" busy={busyId === current.id} busyLabel="Saving">
					Mark done
				</Button>
			</form>
		{/if}
	{/snippet}
</DetailPanel>

{#if data.manage}
	<Sheet bind:open={adding} title="Add a job" side="right" size="tall">
		<UpkeepForm
			items={data.items}
			guides={data.guides}
			problems={formEditing ? {} : problems}
			oncancel={() => (adding = false)}
			onsaved={() => (adding = false)}
		/>
	</Sheet>
{/if}

<style>
	.blank {
		flex: 1 1 auto;
		display: grid;
		place-items: center;
		padding: var(--s-8) var(--s-5);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--e-1);
	}
	.job {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.what {
		font-weight: var(--w-semi);
		overflow-wrap: anywhere;
	}
	.sub {
		display: none;
		font-size: var(--t-sm);
		font-weight: var(--w-regular);
		color: var(--ink2);
	}
	@media (min-width: 720px) and (max-width: 1279.98px) {
		.sub {
			display: block;
		}
	}
	.detail {
		display: flex;
		flex-direction: column;
		gap: var(--s-5);
	}
	.state,
	.how,
	.detail p {
		margin: 0;
	}
	.facts {
		display: grid;
		gap: var(--s-2);
		margin: 0;
	}
	.facts div {
		display: grid;
		grid-template-columns: 7rem minmax(0, 1fr);
		gap: var(--s-3);
	}
	dt {
		color: var(--ink2);
	}
	dd {
		margin: 0;
		font-weight: var(--w-semi);
		overflow-wrap: anywhere;
	}
	section {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		min-width: 0;
	}
	h3 {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	.how {
		white-space: pre-line;
		max-width: 60ch;
	}
	.log {
		margin: 0;
		padding-left: var(--s-4);
		color: var(--ink2);
	}
	.lead {
		padding-top: var(--s-4);
		border-top: 1px solid var(--ln);
	}
	.leadrow {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.done {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		gap: var(--s-2);
	}
	.done :global(.field) {
		flex: 1 1 12rem;
	}
</style>
