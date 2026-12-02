<script lang="ts">
	// A team and a level, two short pick-one rows made of buttons (never drag): the team (AV,
	// Creative, Youth social, Worship) and, when the picker may give more than one, Member or
	// Lead. AV has no Lead (the coordinators lead AV), so choosing AV drops the level back to
	// Member and says why in one quiet line. Used by the Roles screen (the add form) and by a
	// team lead's "Your team", which offers Member only. Posts `team` and `level` (the names
	// can be changed). Controls are the density tokens: 44px under a coarse pointer.
	import { Segmented } from '#lib/components/ui/index.js';
	import { LEVEL_LABELS, TEAM_LABELS, levelsOf, type TeamId, type TeamLevel } from '#lib/teams.js';

	let {
		teams,
		levels = ['member', 'lead'],
		team = $bindable(),
		level = $bindable('member'),
		name = 'team',
		levelName = 'level'
	}: {
		/** The teams on offer, in order. */
		teams: readonly TeamId[];
		/** The levels the person using the picker may give. One level means no picker for it. */
		levels?: readonly TeamLevel[];
		team: TeamId;
		level?: TeamLevel;
		/** Radio group names, unique per page. */
		name?: string;
		levelName?: string;
	} = $props();

	// What this team really has, cut to what may be given here.
	const offered = $derived(levelsOf(team).filter((l) => levels.includes(l)));
	// Choosing a team that lacks the chosen level (AV and Lead) falls back to Member.
	$effect(() => {
		if (!offered.includes(level) && offered.length) level = offered[0];
	});
	const avNote = $derived(team === 'av' && levels.includes('lead'));
</script>

<div class="tp">
	{#if teams.length > 1}
		<Segmented
			{name}
			legend="Team"
			bind:value={() => team, (v) => (team = v as TeamId)}
			options={teams.map((t) => ({ value: t, label: TEAM_LABELS[t] }))}
		/>
	{:else}
		<input type="hidden" {name} value={team} />
		<p class="fixed"><span class="k">Team</span> {TEAM_LABELS[team]}</p>
	{/if}
	{#if offered.length > 1}
		<Segmented
			name={levelName}
			legend="Level"
			bind:value={() => level, (v) => (level = v as TeamLevel)}
			options={offered.map((l) => ({ value: l, label: LEVEL_LABELS[l] }))}
		/>
	{:else}
		<input type="hidden" name={levelName} value={offered[0] ?? level} />
		{#if levels.length === 1}
			<p class="fixed"><span class="k">Level</span> {LEVEL_LABELS[offered[0] ?? level]}</p>
		{/if}
	{/if}
	{#if avNote}
		<p class="note">AV has no Lead. The coordinators are AV's leads.</p>
	{/if}
</div>

<style>
	.tp {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3) var(--s-4);
		min-width: 0;
	}
	.fixed {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--btn-h);
		margin: 0;
		color: var(--ink);
	}
	.k {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.note {
		flex-basis: 100%;
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
