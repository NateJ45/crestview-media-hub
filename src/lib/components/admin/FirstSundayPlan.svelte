<script lang="ts">
	// On a person's page: their planned first (shadow) Sunday and who they sit with, the form
	// to set or change it, and their "How was it?". Saved in the hub only: nothing goes to the
	// Sheet and nobody is emailed (newcomers.manage; the page's actions check it).
	import Icon from '../Icon.svelte';
	import { Badge, Button, Card, Field } from '../ui/index.js';
	import { TRAINING_INFO, TRAINING_JOBS } from '#lib/admin-info.js';
	import { feelWords } from '#lib/first-sunday.js';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import { rise } from '#lib/motion.js';
	import { longDate } from '#lib/team.js';
	import type { ShadowPlan } from '#lib/server/newcomer.js';

	let {
		person,
		plan,
		days,
		buddies,
		suggested = 'sound',
		base = '',
		plain = false
	}: {
		/** The person page the form posts to, when it sits elsewhere (an enquiry card): `/admin/people/Avery`. */
		base?: string;
		/** No card around it: the day, job and buddy pickers alone, for inside a detail panel. */
		plain?: boolean;
		person: string;
		plan: ShadowPlan | null;
		days: string[];
		/** Rota names who can be picked (On rota, not this person). */
		buddies: string[];
		/** The job to start the form on. */
		suggested?: string;
	} = $props();

	let date = $state('');
	let job = $state('');
	let buddy = $state('');
	let opened = $state<string | null>(null);
	$effect.pre(() => {
		const key = plan ? `${plan.id}` : 'none';
		if (opened === key) return;
		opened = key;
		date = plan?.date ?? days[0] ?? '';
		job = plan?.job ?? suggested;
		buddy = plan?.buddy ?? '';
	});
	const dayOptions = $derived(
		[...new Set([...(plan ? [plan.date] : []), ...days])]
			.sort()
			.map((d) => ({ value: d, label: longDate(d) }))
	);
	let busy = $state(false);
	let offBusy = $state(false);
</script>

{#snippet body()}
	{#if plan}
		<p class="now" in:rise>
			<Icon name="calendar" size={20} />
			<span>
				<strong>{longDate(plan.date)}</strong>, watching {TRAINING_INFO[plan.job].job}{plan.buddy
					? `, with ${plan.buddy}`
					: ''}.
			</span>
		</p>
	{/if}
	{#if plan?.howAt && plan.feel}
		<div class="how" in:rise>
			<p>
				<Icon name="heart" size={20} /><strong>
					How was it? {plan.feel} of 5, {feelWords(plan.feel)}
				</strong>
			</p>
			{#if plan.howNote}<p class="note">{plan.howNote}</p>{/if}
		</div>
	{/if}
	<form
		class="form"
		method="POST"
		action="{base}?/plan"
		use:busyEnhance={{ toast: true, reset: false, busy: (b) => (busy = b) }}
	>
		<Field
			type="select"
			id="fs-date"
			name="date"
			label="Day"
			bind:value={date}
			options={dayOptions}
		/>
		<Field
			type="select"
			id="fs-job"
			name="job"
			label="Watching"
			bind:value={job}
			options={TRAINING_JOBS.map((j) => ({ value: j, label: TRAINING_INFO[j].job }))}
		/>
		<Field
			type="select"
			id="fs-buddy"
			name="buddy"
			label="Buddy"
			bind:value={buddy}
			options={[
				{ value: '', label: 'Not picked yet' },
				...buddies.map((b) => ({ value: b, label: b }))
			]}
		/>
		<div class="go"><Button type="submit" icon="check" {busy}>Save the day</Button></div>
	</form>
	{#if plan}
		<form
			method="POST"
			action="{base}?/cancelPlan"
			use:busyEnhance={{ toast: true, busy: (b) => (offBusy = b) }}
		>
			<Button type="submit" variant="quiet" busy={offBusy}>
				Take {person}'s day off the plan
			</Button>
		</form>
	{/if}
	<p class="hint">Kept in the hub only. Nobody is emailed and the Sheet does not change.</p>
{/snippet}

{#if plain}
	<div class="plain">{@render body()}</div>
{:else}
	<div id="first-sunday" class="anchor">
		<Card tour="person-first-sunday" title="First Sunday">
			{#snippet action()}
				{#if plan}
					<Badge tone={plan.buddy ? 'ok' : 'warn'} dot>
						{plan.buddy ? 'Day and buddy set' : 'Needs a buddy'}
					</Badge>
				{:else}
					<Badge tone="neutral" dot>No day yet</Badge>
				{/if}
			{/snippet}
			{@render body()}
		</Card>
	</div>
{/if}

<style>
	.plain {
		display: grid;
		gap: var(--s-3);
	}
	.anchor {
		scroll-margin-top: calc(var(--rail-top, 0px) + var(--gutter));
	}
	p {
		margin: 0;
	}
	.now,
	.how p:first-child {
		display: flex;
		align-items: center;
		gap: var(--s-2);
	}
	.how {
		display: grid;
		gap: var(--s-2);
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--accbg);
	}
	.note {
		overflow-wrap: anywhere;
		white-space: pre-line;
	}
	.form {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr));
		gap: var(--s-3);
		align-items: end;
	}
	.form > :global(*) {
		min-width: 0;
	}
	.hint {
		color: var(--ink3);
		font-size: var(--t-sm);
	}
</style>
