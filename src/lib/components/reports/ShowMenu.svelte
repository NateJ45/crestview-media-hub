<script lang="ts">
	// The Reports page's "Show" menu (Report, Rota health, Song log) and, on Rota health, a Team
	// menu (AV, Creative). Each is drawn only when the person may open more than one choice, so a
	// Creative-only leader or church staff get no menu at all.
	import { goto } from '$app/navigation';
	import { ViewMenu } from '#lib/components/ui/index.js';
	import {
		HEALTH_TEAM_LABELS,
		REPORT_SHOW_LABELS,
		reportShowHref,
		type HealthTeam,
		type ReportShow
	} from '#lib/reports-views.js';

	let {
		show,
		shows,
		team,
		teams = []
	}: {
		show: ReportShow;
		shows: readonly ReportShow[];
		team?: HealthTeam;
		teams?: readonly HealthTeam[];
	} = $props();
</script>

{#if shows.length > 1}
	<ViewMenu
		options={shows.map((v) => ({ value: v, label: REPORT_SHOW_LABELS[v] }))}
		value={show}
		onpick={(v) => goto(reportShowHref(v as ReportShow, team))}
	/>
{/if}
{#if show === 'health' && teams.length > 1 && team}
	<ViewMenu
		label="Team"
		options={teams.map((t) => ({ value: t, label: HEALTH_TEAM_LABELS[t] }))}
		value={team}
		onpick={(t) => goto(reportShowHref('health', t as HealthTeam))}
	/>
{/if}
