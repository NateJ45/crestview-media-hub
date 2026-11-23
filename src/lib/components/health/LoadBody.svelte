<script lang="ts">
	// "Sundays each person serves": this year against last as a DumbbellChart, guides at 1 in 3
	// and 1 in 2 of the year's service days, a badge on anyone above their max per month.
	import { Badge, DumbbellChart, type DumbbellRow } from '#lib/components/ui/index.js';
	import { PACE_TONE, PACE_WORDS, type LoadReport } from '#lib/rota-health.js';
	import './health.css';

	let { report }: { report: LoadReport } = $props();

	const team = $derived(report.team);
	const maxDays = $derived(Math.max(team.serviceDays, report.prevTeam?.serviceDays ?? 0, 1));
	type LoadRow = DumbbellRow & { overMax: boolean };
	const rows = $derived<LoadRow[]>(
		report.people.map((p) => ({
			name: p.rota,
			current: p.current ? p.served : null,
			prev: p.prev,
			tone: PACE_TONE[p.pace],
			word: PACE_WORDS[p.pace],
			left: !p.current,
			overMax: p.current && p.overMax,
			note: p.current && p.overMax ? 'Above their max per month' : undefined
		}))
	);
	const guides = $derived(
		team.serviceDays
			? [
					{ at: team.serviceDays / 3, label: '1 in 3' },
					{ at: team.serviceDays / 2, label: '1 in 2' }
				]
			: []
	);
</script>

{#if rows.length === 0}
	<p class="hl-calm">Nobody has served in {report.year} or {report.year - 1} yet.</p>
{:else}
	<p class="hl-reading">
		Each line runs from last year's count to this year's. The dot's colour and the words say the
		pace; the dashed lines are 1 in 3 and 1 in 2 of {report.year}'s {team.serviceDays} service days.
	</p>
	<DumbbellChart
		{rows}
		max={maxDays}
		{guides}
		caption="Sundays served by each person, {report.year - 1} and {report.year}"
		thisLabel={String(report.year)}
		prevLabel={String(report.year - 1)}
	>
		{#snippet badge(r)}
			{#if r.overMax}<Badge tone="warn">Above their max per month</Badge>{/if}
		{/snippet}
	</DumbbellChart>
{/if}
