<script lang="ts">
	// The Sheet's Monday jobs, done by the hub (step A6, docs/REFERENCE.md "Housekeeping"): what the
	// job would change if it ran now, what is worth a look, and the last Mondays. Read only: no
	// buttons. Calm words, never red. Rota names only.
	import { Card } from '#lib/components/ui/index.js';
	import { changeWords, countsOf, problemWords, type HkPlan } from '#lib/rota-housekeeping.js';
	import type { HkRun } from '#lib/server/av-housekeeping.js';

	let {
		plan,
		runs,
		hub,
		day
	}: { plan: HkPlan | null; runs: HkRun[]; hub: boolean; day: (iso: string) => string } = $props();

	/** Long lists stop here; the summary line still has the full count. */
	const MAX = 20;
	const counts = $derived(plan ? countsOf(plan) : null);
	const lines = $derived.by(() => {
		if (!plan) return [];
		const span =
			plan.sundays.length > 1
				? `Add ${plan.sundays.length} Sundays, ${day(plan.sundays[0])} to ${day(plan.sundays[plan.sundays.length - 1])}`
				: plan.sundays.map((d) => `Add Sunday ${day(d)}`).join('');
		return [
			span,
			...plan.specials.map((s) => `Add ${s.note} on ${day(s.date)}`),
			...plan.times.map((t) => `Give the time: ${t.note} on ${day(t.date)}`),
			...plan.leavers.map((r) => `Take ${r} off the rota: their last Sunday has passed`),
			...plan.training.map((t) => `Add a Training row for ${t.rota}`),
			...plan.tableProblems,
			...plan.names.map((n) => `${day(n.date)}: "${n.name}" is not on the Roster`),
			...plan.wrongJob.map((w) => `${day(w.date)}, ${w.rota} on ${w.job}: ${w.why}`),
			...plan.emails.map((r) => `${r}'s email address does not read as one`),
			...plan.noTime.map((t) => `${t.title} on ${day(t.date)} has no time yet`)
		].filter(Boolean);
	});
	const ran = (r: HkRun) => {
		if (r.state === 'failed') return 'did not finish, and tries again that day';
		const changes = changeWords(r.counts);
		if (!changes) return 'nothing to change';
		return `${r.mode === 'write' ? 'added or moved' : 'would add or move'} ${changes}`;
	};
</script>

<Card class="s-12" title="Weekly housekeeping" sem="av-diffs">
	<p>
		{hub
			? 'The hub does this on Mondays.'
			: 'The Sheet still does this on Mondays. The hub only counts what it would do.'}
	</p>
	{#if !counts}
		<p>This could not be worked out just now.</p>
	{:else}
		<p>
			<strong>If it ran now:</strong>
			{changeWords(counts) || 'nothing to change'}.
			{#if problemWords(counts)}Worth a look: {problemWords(counts)}.{/if}
		</p>
		{#if lines.length}
			<ul>
				{#each lines.slice(0, MAX) as line, i (i)}
					<li>{line}</li>
				{/each}
			</ul>
			{#if lines.length > MAX}<p>And {lines.length - MAX} more.</p>{/if}
		{/if}
	{/if}
	{#if runs.length}
		<p><strong>Last Mondays</strong></p>
		<ul>
			{#each runs as r (r.weekOf + r.mode)}
				<li>{day(r.weekOf)}: {ran(r)}</li>
			{/each}
		</ul>
	{:else}
		<p>No Monday run yet.</p>
	{/if}
</Card>

<style>
	p {
		margin: 0 0 var(--s-2);
	}
	ul {
		margin: 0 0 var(--s-3);
		padding-left: var(--s-5);
		overflow-wrap: anywhere;
	}
</style>
