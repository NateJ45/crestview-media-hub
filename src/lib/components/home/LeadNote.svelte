<script lang="ts">
	// A leader's way into Needs you from their own home (lead-nav.ts, DESIGN.md "Lead group and
	// Hub settings"): one quiet row, only while something waits on them, never a card or a lead,
	// never red. The number is the rail's Needs you count (the same queue as the page). Gone when
	// nothing waits: no zero row. Never in a previewed home.
	import { page } from '$app/state';
	import { ListRow } from '#lib/components/ui/index.js';
	import { leadGroups, leadTeamFor } from '#lib/lead-nav.js';

	const roles = $derived(page.data.myRoles);
	const navTeam = $derived((page.data as { navTeam?: string | null }).navTeam);
	const href = $derived(
		leadGroups(roles, leadTeamFor(roles, page.url.pathname, navTeam)).find((g) => g.key === 'today')
			?.href ?? null
	);
	const n = $derived(
		Math.max(0, Number((page.data as { rail?: { needs?: number } }).rail?.needs ?? 0))
	);
</script>

{#if href && n > 0}
	<ul class="lead-note" data-tour="lead-note">
		<ListRow
			{href}
			sem="today"
			size="dense"
			title={n === 1 ? '1 thing needs you as a leader' : `${n} things need you as a leader`}
			meta="Needs you, in Lead"
		/>
	</ul>
{/if}

<style>
	.lead-note {
		list-style: none;
		margin: 0 0 var(--s-4);
		padding: 0;
	}
</style>
