<script lang="ts">
	// Three things worth a look (docs/REFERENCE.md "Rota health"): jobs with fewer than three people able to
	// do them alone, anyone down for more Sundays than is fair or than they asked, and what the
	// draft rota helper could not fill. Coordinators only (health.read).
	import { serviceName } from '#lib/catalog.js';
	import { Button, Card, JobCell, ListRow, Sheet } from '#lib/components/ui/index.js';
	import { toast } from '#lib/toast.svelte.js';
	import DecisionForm from './DecisionForm.svelte';
	import type { Answer } from './answer.js';
	import Icon from '../Icon.svelte';
	import { TRAINING_INFO } from '#lib/admin-info.js';
	import { SOLO_MIN, type HeavyMonth, type SoloJob } from '#lib/rota-health.js';
	import { fmtDay, plural } from './dates.js';

	let {
		solo,
		heavy,
		unfilled,
		answer = null
	}: {
		solo: SoloJob[];
		heavy: HeavyMonth[];
		unfilled: { id: string; date: string; job: string; service: string; why: string }[];
		answer?: Answer | null;
	} = $props();

	// "Note a decision" opens the Decisions form in a Sheet, prefilled with the item's words.
	let noting = $state(false);
	let prefill = $state({
		id: '',
		title: '',
		owner: '',
		by: '',
		status: 'open',
		note: ''
	});
	let sheetKey = $state(0);
	function note(title: string, why: string) {
		prefill = { id: '', title, owner: '', by: '', status: 'open', note: why };
		sheetKey += 1;
		noting = true;
	}
	function saved(message: string) {
		noting = false;
		toast.show({ message, tone: 'ok' });
	}

	const monthName = (m: string) =>
		new Date(`${m}-15T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
	const under = $derived(solo.filter((s) => s.under).length);
	const SHOWN = 6;
	type Job = 'sound' | 'pp' | 'stream' | 'cam';
</script>

<Card
	class="s-4 m-12"
	sem="training-by-job"
	title="Rule of three"
	figure={under ? `${under} under three` : 'All three or more'}
	figureTone={under ? 'warn' : 'default'}
	pad="flush"
>
	<ul class="solo">
		{#each solo as j (j.job)}
			<li>
				<JobCell job={TRAINING_INFO[j.job].tone as Job} name={TRAINING_INFO[j.job].job} />
				<span class="n"><strong>{j.solo}</strong> can do it alone</span>
				{#if j.under}
					<span class="flag"><Icon name="alert" size={16} /> Under {SOLO_MIN}</span>
				{:else}
					<span class="ok"><Icon name="check" size={16} /> Enough</span>
				{/if}
				{#if j.under}
					<span class="note">
						<Button
							variant="quiet"
							size="sm"
							onclick={() =>
								note(
									`${TRAINING_INFO[j.job].job}: fewer than ${SOLO_MIN} can do it alone`,
									`${j.solo} can do it alone.`
								)}
						>
							Note a decision<span class="visually-hidden">: {TRAINING_INFO[j.job].job}</span>
						</Button>
					</span>
				{/if}
			</li>
		{/each}
	</ul>
</Card>

<Card
	class="s-4 m-12"
	sem="people"
	title="Down for a lot"
	figure={heavy.length ? `${heavy.length} to look at` : 'Nobody'}
	figureTone={heavy.length ? 'warn' : 'default'}
	pad={heavy.length ? 'flush' : 'line'}
>
	{#if heavy.length === 0}
		<p class="none">Nobody is over two Sundays a month, or over what they asked.</p>
	{:else}
		<ul class="ui-list">
			{#each heavy.slice(0, SHOWN) as h (h.month + h.name)}
				<ListRow
					title="{h.name}: {h.count} in {monthName(h.month)}"
					meta={h.beyondAsked ? `Asked for up to ${h.asked} a month` : 'More than two in a month'}
				>
					{#snippet trailing()}
						<Button
							variant="quiet"
							size="sm"
							onclick={() =>
								note(
									`${h.name}: ${h.count} Sundays in ${monthName(h.month)}`,
									h.beyondAsked
										? `Asked for up to ${h.asked} a month.`
										: 'More than two in a month.'
								)}
						>
							Note a decision<span class="visually-hidden">: {h.name}</span>
						</Button>
					{/snippet}
				</ListRow>
			{/each}
		</ul>
		{#if heavy.length > SHOWN}
			<p class="more">And {heavy.length - SHOWN} more.</p>
		{/if}
	{/if}
</Card>

<Card
	class="s-4 m-12"
	sem="swaps"
	title="Nobody fits"
	figure={unfilled.length ? plural(unfilled.length, 'job', 'jobs') : 'None'}
	figureTone={unfilled.length ? 'warn' : 'default'}
	link={{ href: '/my/schedule?view=weeks&suggest=1&weeks=8', label: 'Suggestions' }}
	pad={unfilled.length ? 'flush' : 'line'}
>
	{#if unfilled.length === 0}
		<p class="none">Every open job in the next eight weeks has someone who could do it.</p>
	{:else}
		<ul class="ui-list">
			{#each unfilled.slice(0, SHOWN) as u (u.id)}
				<ListRow title="{fmtDay(u.date)}: {serviceName(u.service)} {u.job}" meta={u.why}>
					{#snippet trailing()}
						<Button
							variant="quiet"
							size="sm"
							onclick={() =>
								note(
									`${fmtDay(u.date)}: ${serviceName(u.service)} ${u.job} has nobody who fits`,
									u.why
								)}
						>
							Note a decision<span class="visually-hidden">
								: {fmtDay(u.date)}
								{serviceName(u.service)}
								{u.job}
							</span>
						</Button>
					{/snippet}
				</ListRow>
			{/each}
		</ul>
		{#if unfilled.length > SHOWN}
			<p class="more">And {unfilled.length - SHOWN} more in Suggestions.</p>
		{/if}
	{/if}
</Card>

<Sheet bind:open={noting} title="Note a decision" side="right">
	{#if noting}
		{#key sheetKey}
			<DecisionForm decision={prefill} {answer} onsaved={saved} />
		{/key}
	{/if}
</Sheet>

<style>
	.note {
		grid-column: 1 / -1;
		padding-left: calc(var(--s-1h) + var(--s-3));
	}
	.solo {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.solo li > :global(:first-child) {
		grid-column: 1;
		grid-row: 1;
	}
	.solo li {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: 0 var(--s-3);
		min-height: var(--row-h, 44px);
		padding: var(--s-2) var(--s-4);
		border-top: 1px solid var(--ln);
	}
	.solo li:first-child {
		border-top: 0;
	}
	.n {
		grid-column: 1;
		grid-row: 2;
		padding-left: calc(var(--s-1h) + var(--s-3));
		font-size: var(--t-sm);
		color: var(--ink2);
		font-variant-numeric: tabular-nums;
	}
	.flag,
	.ok {
		grid-column: 2;
		grid-row: 1 / span 2;
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		min-width: 6rem;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
	}
	.flag {
		color: var(--warn);
	}
	.ok {
		color: var(--ink2);
	}
	.none {
		margin: 0;
		color: var(--ink2);
	}
	.more {
		margin: 0;
		padding: var(--s-2) var(--s-4) var(--s-3);
		font-size: var(--t-sm);
		color: var(--ink2);
	}
</style>
