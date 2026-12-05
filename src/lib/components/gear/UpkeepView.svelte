<script lang="ts">
	// Gear upkeep: recurring jobs on gear and rooms, grouped by when they are due. Due is neutral;
	// "Overdue" is amber words, never red (Gear rule). Anyone on the team marks a job done with an
	// optional note and its next date rolls; leaders add, edit and archive.
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import GearTabs from '#lib/components/gear/GearTabs.svelte';
	import UpkeepForm from '#lib/components/gear/UpkeepForm.svelte';
	import { Badge, Button, Card, EmptyState, Field, PageHeader } from '#lib/components/ui/index.js';
	import { everyWords, upkeepState, upkeepWords, type UpkeepProblems } from '#lib/gear-upkeep.js';
	import { expand } from '#lib/motion.js';
	import type { ActionData, PageProps } from '../../../routes/(team)/my/gear/upkeep/$types';

	let { data, form }: Pick<PageProps, 'data' | 'form'> = $props();

	// "30 Oct" for a stored YYYY-MM-DD (noon, so no time zone can move the day).
	const shortDate = (iso: string) =>
		new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { day: 'numeric', month: 'short' });

	let adding = $state(false);
	let editing = $state<string | null>(null);
	let notes = $state<Record<string, string>>({});
	let busyId = $state<string | null>(null);

	const groups = $derived.by(() => {
		const g = {
			due: [] as typeof data.jobs,
			soon: [] as typeof data.jobs,
			later: [] as typeof data.jobs
		};
		for (const j of data.jobs) {
			const s = upkeepState(j.nextDue, data.today);
			if (s === 'due' || s === 'overdue') g.due.push(j);
			else if (s === 'soon') g.soon.push(j);
			else g.later.push(j);
		}
		return g;
	});
	const sections = $derived([
		{ key: 'due', title: 'Due now', jobs: groups.due },
		{ key: 'soon', title: 'Coming up', jobs: groups.soon },
		{ key: 'later', title: 'Later', jobs: groups.later }
	]);

	const problems = $derived(
		((form as (ActionData & { problems?: UpkeepProblems; editing?: string }) | null)?.problems ??
			{}) as UpkeepProblems
	);
	const formEditing = $derived((form as { editing?: string } | null)?.editing ?? '');
	const message = $derived((form as { message?: string } | null)?.message ?? '');
	const where = (j: (typeof data.jobs)[number]) => j.gearName || j.room || 'Whole room';
</script>

<svelte:head><title>Gear upkeep · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title="Gear"
		status={groups.due.length
			? `${groups.due.length} due now · ${data.jobs.length} ${data.jobs.length === 1 ? 'job' : 'jobs'}`
			: `${data.jobs.length} ${data.jobs.length === 1 ? 'job' : 'jobs'}, all up to date`}
		lede="The regular jobs that keep the booths working: what, how often and when it was last done."
	>
		{#snippet actions()}
			{#if data.manage}
				<Button icon="plus" onclick={() => (adding = !adding)}>Add a job</Button>
			{/if}
		{/snippet}
	</PageHeader>
	<GearTabs current="/my/gear/upkeep" />

	{#if message}<p class="note" role="status">{message}</p>{/if}

	{#if adding && data.manage}
		<div transition:expand>
			<Card title="Add a job">
				<UpkeepForm
					items={data.items}
					guides={data.guides}
					problems={formEditing ? {} : problems}
					oncancel={() => (adding = false)}
					onsaved={() => (adding = false)}
				/>
			</Card>
		</div>
	{/if}

	{#if data.jobs.length === 0}
		<EmptyState title="No regular jobs yet" icon="wrench">
			A leader can add the jobs that come round, like fresh mic batteries or a firmware check.
		</EmptyState>
	{/if}

	{#each sections as sec (sec.key)}
		{#if sec.jobs.length}
			<Card title={sec.title} figure={String(sec.jobs.length)}>
				<ul class="jobs">
					{#each sec.jobs as j (j.id)}
						{@const st = upkeepState(j.nextDue, data.today)}
						<li class="job">
							<div class="top">
								<div class="what">
									<strong>{j.what}</strong>
									<span class="sub">
										{where(j)} · {everyWords(j.everyN, j.everyUnit)}{j.role ? ` · ${j.role}` : ''}
									</span>
								</div>
								<Badge tone={st === 'overdue' ? 'warn' : st === 'later' ? 'neutral' : 'info'}>
									{upkeepWords(j.nextDue, data.today)}
								</Badge>
							</div>
							<p class="sub">
								{#if j.lastDone}Last done {shortDate(j.lastDone)}{j.lastDoneBy
										? ` by ${j.lastDoneBy}`
										: ''}.{:else}Not done yet.{/if}
							</p>
							<details class="more">
								<summary>How to and history</summary>
								{#if j.howto}<p class="how">{j.howto}</p>{/if}
								{#if j.guide && j.guideTitle}
									<p><a href="/wiki/{j.guide}">{j.guideTitle}</a></p>
								{/if}
								{#if j.log.length}
									<ul class="log">
										{#each j.log as l, i (i)}
											<li>
												{shortDate(l.doneOn)}{l.by ? `, ${l.by}` : ''}{l.note ? `: ${l.note}` : ''}
											</li>
										{/each}
									</ul>
								{:else if !j.howto && !j.guide}
									<p class="sub">Nothing written down yet.</p>
								{/if}
							</details>
							<form
								method="POST"
								action="?/done"
								class="done"
								use:enhance={() => {
									busyId = j.id;
									return async ({ update }) => {
										await update({ reset: false });
										notes[j.id] = '';
										busyId = null;
										await invalidateAll();
									};
								}}
							>
								<input type="hidden" name="id" value={j.id} />
								<input type="hidden" name="expected" value={j.nextDue} />
								<Field
									label="Note"
									id="note-{j.id}"
									name="note"
									bind:value={() => notes[j.id] ?? '', (v) => (notes[j.id] = v)}
									max={200}
									optional
									hideLabel
									placeholder="Add a note (optional)"
								/>
								<Button
									type="submit"
									variant="secondary"
									icon="check"
									busy={busyId === j.id}
									busyLabel="Saving"
								>
									Done
								</Button>
							</form>
							{#if data.manage}
								<div class="lead">
									<Button
										variant="quiet"
										size="sm"
										onclick={() => (editing = editing === j.id ? null : j.id)}
									>
										{editing === j.id ? 'Close' : 'Edit'}
									</Button>
									<form
										method="POST"
										action="?/archive"
										use:enhance={() =>
											async ({ update }) =>
												update()}
									>
										<input type="hidden" name="id" value={j.id} />
										<Button type="submit" variant="quiet" size="sm">Archive</Button>
									</form>
								</div>
								{#if editing === j.id}
									<div transition:expand>
										<UpkeepForm
											job={j}
											items={data.items}
											guides={data.guides}
											problems={formEditing === j.id ? problems : {}}
											oncancel={() => (editing = null)}
											onsaved={() => (editing = null)}
										/>
									</div>
								{/if}
							{/if}
						</li>
					{/each}
				</ul>
			</Card>
		{/if}
	{/each}
</div>

<style>
	.jobs {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
	}
	.job {
		display: grid;
		gap: var(--s-2);
		padding: var(--s-3) 0;
		border-top: 1px solid var(--bd);
	}
	.job:first-child {
		border-top: 0;
		padding-top: 0;
	}
	.top {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: var(--s-3);
		flex-wrap: wrap;
	}
	.what {
		display: grid;
		gap: var(--s-h);
		min-width: 0;
	}
	.sub {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.how {
		white-space: pre-line;
		margin: var(--s-2) 0;
	}
	.more summary {
		cursor: pointer;
		font-size: var(--t-sm);
		color: var(--ink2);
		min-height: var(--control, 2.5rem);
		display: flex;
		align-items: center;
	}
	.log {
		margin: 0;
		padding-left: var(--s-4);
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.done {
		display: flex;
		gap: var(--s-2);
		align-items: flex-start;
		flex-wrap: wrap;
	}
	.done :global(.field) {
		flex: 1 1 14rem;
	}
	.lead {
		display: flex;
		gap: var(--s-2);
	}
	.note {
		margin: 0;
		color: var(--ink2);
	}
</style>
