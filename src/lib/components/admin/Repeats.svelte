<script lang="ts">
	// The repeating special services inside Rota setup's "Special services" (DESIGN.md "Rota
	// setup"): a row each, with how often and the next date. A row opens one sheet with the coming
	// dates (skip one, or bring it back) and "Stop repeating", which is asked first. Nobody is
	// ever taken off: a date with someone on it stays.
	import { enhance } from '$app/forms';
	import {
		Button,
		ConfirmSheet,
		Hidden,
		ListRow,
		Sheet,
		SplitList,
		SplitRow
	} from '#lib/components/ui/index.js';
	import Notice from '#lib/components/content/Notice.svelte';
	import { placeName, serviceName } from '#lib/catalog.js';
	import { ruleWords } from '#lib/repeat-rule.js';
	import type { RepeatView } from '#lib/server/repeats.js';
	import { dayDate } from '#lib/team.js';

	let { repeats, canShare }: { repeats: RepeatView[]; canShare: boolean } = $props();

	/** How many coming dates the sheet lists. */
	const SHOWN = 8;

	let open = $state(false);
	let id = $state('');
	let confirm = $state(false);
	let busy = $state(false);
	let problem = $state('');
	let stopForm = $state<HTMLFormElement>();
	const repeat = $derived(repeats.find((r) => r.id === id));

	const next = (r: RepeatView) => r.dates.find((d) => !d.off);
	const words = (r: RepeatView) =>
		`${ruleWords(r.rule, r.start)}${r.times ? `, ${r.times}` : ''}${next(r) ? `. Next ${dayDate(next(r)!.date)}.` : ''}`;
	const where = (r: RepeatView) =>
		r.placeOther ||
		placeName(r.placeId) ||
		`Where ${serviceName(r.type === 'cont' ? 'Contemporary' : 'Traditional')} meets`;

	const coming = $derived(repeat?.dates.filter((d) => !d.off) ?? []);
	const held = $derived(coming.filter((d) => d.held).length);
	const empty = $derived(coming.length - held);
	const stopWords = $derived(
		[
			'No more dates are made.',
			empty && `${empty} coming ${empty === 1 ? 'date' : 'dates'} with nobody on come off.`,
			held &&
				`${held} with people on ${held === 1 ? 'stays' : 'stay'}: change ${held === 1 ? 'it' : 'them'} on the Schedule.`
		]
			.filter(Boolean)
			.join(' ')
	);

	function send(done?: () => void) {
		return () => {
			busy = true;
			problem = '';
			return async ({
				update,
				result
			}: {
				update: (o: { reset: boolean }) => Promise<void>;
				result: { type: string; data?: unknown };
			}) => {
				await update({ reset: false });
				if (result.type === 'success') done?.();
				if (result.type === 'failure')
					problem = (result.data as { message?: string }).message ?? 'Could not save.';
				busy = false;
			};
		};
	}
</script>

<ul class="ui-list">
	{#each repeats as r (r.id)}
		<ListRow
			title={r.name}
			meta={words(r)}
			onclick={() => {
				id = r.id;
				problem = '';
				open = true;
			}}
		/>
	{/each}
</ul>

{#if repeat}
	<Sheet bind:open title={repeat.name} subtitle="Nobody is emailed." side="right" size="tall">
		{#if problem}<Notice bad>{problem}</Notice>{/if}
		<SplitList label="How it repeats">
			<SplitRow term="How often">{ruleWords(repeat.rule, repeat.start)}</SplitRow>
			<SplitRow term="Time">{repeat.times || 'No time set'}</SplitRow>
			<SplitRow term="Place">{where(repeat)}</SplitRow>
			{#if repeat.until}<SplitRow term="Last day">{dayDate(repeat.until)}</SplitRow>{/if}
		</SplitList>
		<h3 class="head">Coming dates</h3>
		<ul class="dates">
			{#each repeat.dates.slice(0, SHOWN) as d (d.id)}
				<li>
					<span class="day">
						{dayDate(d.date)}
						{#if d.off}<span class="quiet">Taken off</span>{/if}
						{#if d.held && !d.off}<span class="quiet">Someone is on it</span>{/if}
					</span>
					{#if canShare && !(d.held && !d.off)}
						<form method="POST" action="?/specialOff" use:enhance={send()}>
							<Hidden fields={{ id: d.id, op: d.off ? 'on' : 'off' }} />
							<Button type="submit" variant="secondary" size="sm" disabled={busy}>
								{d.off ? 'Bring back' : 'Skip'}
							</Button>
						</form>
					{/if}
				</li>
			{:else}
				<li class="quiet">No dates yet. The hub adds them as they come into range.</li>
			{/each}
		</ul>
		{#if repeat.dates.length > SHOWN}
			<p class="quiet">And {repeat.dates.length - SHOWN} more.</p>
		{/if}
		{#if canShare}
			<form
				bind:this={stopForm}
				method="POST"
				action="?/repeatStop"
				use:enhance={send(() => (open = false))}
			>
				<Hidden fields={{ id: repeat.id, version: String(repeat.version), name: repeat.name }} />
				<Button type="button" variant="secondary" disabled={busy} onclick={() => (confirm = true)}>
					Stop repeating
				</Button>
			</form>
		{/if}
		{#snippet footer()}
			<Button type="button" variant="secondary" onclick={() => (open = false)}>Close</Button>
		{/snippet}
	</Sheet>
	<ConfirmSheet
		bind:open={confirm}
		title="Stop repeating {repeat.name}"
		body={stopWords}
		confirmLabel="Stop repeating"
		onconfirm={() => {
			confirm = false;
			stopForm?.requestSubmit();
		}}
	/>
{/if}

<style>
	.head {
		margin: var(--s-4) 0 var(--s-2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.dates {
		margin: 0 0 var(--s-4);
		padding: 0;
		list-style: none;
	}
	.dates li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		min-height: var(--row-list);
		border-top: 1px solid var(--ln);
	}
	.day {
		display: grid;
	}
	.quiet {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
