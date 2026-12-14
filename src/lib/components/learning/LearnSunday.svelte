<script lang="ts">
	// "Learn a job on a Sunday" in the Academy: pick a job you are not trained on and a free
	// Sunday, and a leader of that team answers (learn-requests.ts). Below the form, your own
	// asks and how each stands, with "Take back" while it waits.
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { Button, Card, Field, ListRow, StatusChip } from '#lib/components/ui/index.js';
	import { longDate } from '#lib/team.js';
	import type { LearnOptions, LearnStatus } from '#lib/server/learn-requests.js';

	let { learn }: { learn: LearnOptions } = $props();

	const jobs = $derived(learn.jobs.map((j) => ({ value: j.key, label: j.name })));
	const sundays = $derived(learn.sundays.map((s) => ({ value: s.id, label: longDate(s.date) })));
	// The pick, falling back to the first while it is unset or no longer offered.
	let job = $state('');
	let service = $state('');
	const pickedJob = $derived(jobs.some((o) => o.value === job) ? job : (jobs[0]?.value ?? ''));
	const pickedDay = $derived(
		sundays.some((o) => o.value === service) ? service : (sundays[0]?.value ?? '')
	);
	let busy = $state(false);

	const WORDS: Record<
		Exclude<LearnStatus, 'withdrawn'>,
		{ label: string; tone: 'info' | 'ok' | 'neutral' }
	> = {
		open: { label: 'Waiting', tone: 'info' },
		approved: { label: 'Yes', tone: 'ok' },
		declined: { label: 'Not this time', tone: 'neutral' }
	};
</script>

<Card title="Learn a job on a Sunday" pad="flush">
	<div class="body">
		{#if jobs.length && sundays.length}
			<p class="lede">Ask to shadow a job. A leader answers.</p>
			<form
				method="POST"
				action="?/askLearn"
				class="ask"
				use:busyEnhance={{ toast: true, reset: false, busy: (b) => (busy = b) }}
			>
				<Field
					label="Job"
					id="learn-job"
					name="job"
					type="select"
					options={jobs}
					bind:value={() => pickedJob, (v) => (job = v)}
				/>
				<Field
					label="Sunday"
					id="learn-day"
					name="service"
					type="select"
					options={sundays}
					bind:value={() => pickedDay, (v) => (service = v)}
				/>
				<Button type="submit" variant="secondary" {busy}>Ask</Button>
			</form>
		{:else}
			<p class="lede">
				{jobs.length
					? 'There is no free Sunday to ask for in the next eight weeks.'
					: 'You are trained on every job.'}
			</p>
		{/if}
	</div>
	{#if learn.mine.length}
		<ul class="ui-list" aria-label="Your asks">
			{#each learn.mine as a (a.id)}
				<ListRow title={a.jobName} meta={longDate(a.date)} size="dense">
					{#snippet status()}
						{#if a.status !== 'withdrawn'}
							<StatusChip label={WORDS[a.status].label} tone={WORDS[a.status].tone} />
						{/if}
					{/snippet}
					{#snippet trailing()}
						{#if a.status === 'open'}
							<form method="POST" action="?/withdrawLearn" use:busyEnhance={{ toast: true }}>
								<input type="hidden" name="id" value={a.id} />
								<Button type="submit" size="sm" variant="quiet">
									Take back<span class="visually-hidden">
										: {a.jobName} on {longDate(a.date)}
									</span>
								</Button>
							</form>
						{/if}
					{/snippet}
				</ListRow>
			{/each}
		</ul>
	{/if}
</Card>

<style>
	.body {
		display: grid;
		gap: var(--s-3);
		padding: var(--s-3) var(--card-pad);
	}
	.lede {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.ask {
		display: grid;
		gap: var(--s-3);
		align-items: end;
	}
	@media (min-width: 640px) {
		.ask {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
		}
	}
</style>
