<script lang="ts">
	// One person on one team, as a cell of the Teams matrix or a line in a person's sheet. Empty
	// when they are not on it. Otherwise a level chip (Member or Lead) with a small "Schedule" mark
	// when the rota puts them there, which is read only: the matrix header says once that the
	// Sheet changes those. A team the hub stores shows a level picker (admins only) and a
	// "Remove" that asks once in place, then archives. Posts to the page's own `?/teamLevel`
	// and `?/teamRemove`; nothing is deleted. Controls are the density tokens (44px on touch).
	import { enhance } from '$app/forms';
	import { Badge, Button, IconButton } from '#lib/components/ui/index.js';
	import { levelsOf, LEVEL_LABELS, type TeamLevel } from '#lib/teams.js';
	import type { TeamChip } from '#lib/server/teams-screen.js';

	let {
		chip,
		who,
		teamLabel,
		levelPicker = false,
		removable = true,
		showTeam = false
	}: {
		/** Their place on this team; undefined when they are not on it. */
		chip?: TeamChip;
		/** The person's name, for the spoken labels. */
		who: string;
		teamLabel: string;
		/** Admins may move a stored row between Member and Lead. */
		levelPicker?: boolean;
		/** Whether the person looking may remove this stored row (a lead: members only). */
		removable?: boolean;
		/** Say the team's name first (in a person's sheet, where there is no column head). */
		showTeam?: boolean;
	} = $props();

	let asking = $state(false);
	let busy = $state(false);
	const done = () => {
		busy = true;
		return async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
			await update({ reset: false });
			asking = false;
			busy = false;
		};
	};
	const submitOnChange = (e: Event) => (e.currentTarget as HTMLSelectElement).form?.requestSubmit();
</script>

{#if chip}
	<span class="cell">
		{#if showTeam}<strong class="team">{teamLabel}</strong>{/if}
		{#if chip.stored && levelPicker && levelsOf(chip.team).length > 1}
			<form method="POST" action="?/teamLevel" use:enhance={done}>
				<input type="hidden" name="id" value={chip.stored.id} />
				<select
					name="level"
					class="lvl"
					aria-label={`Level of ${who} on ${teamLabel}`}
					value={chip.stored.level}
					disabled={busy}
					onchange={submitOnChange}
				>
					{#each levelsOf(chip.team) as l (l)}
						<option value={l}>{LEVEL_LABELS[l as TeamLevel]}</option>
					{/each}
				</select>
			</form>
		{:else}
			<Badge tone={chip.level === 'lead' ? 'info' : 'neutral'}>{chip.levelLabel}</Badge>
		{/if}
		{#if chip.derivedFrom.length}
			<span class="src">
				Schedule<span class="visually-hidden">: {chip.derivedFrom.join(' and ')}</span>
			</span>
		{/if}
		{#if chip.stored && removable}
			{#if asking}
				<form method="POST" action="?/teamRemove" use:enhance={done} class="ask">
					<input type="hidden" name="id" value={chip.stored.id} />
					<span class="q">Remove?</span>
					<Button type="submit" variant="quiet" disabled={busy}>
						Yes<span class="visually-hidden">, take {who} off {teamLabel}</span>
					</Button>
					<Button type="button" variant="quiet" onclick={() => (asking = false)}>
						Keep<span class="visually-hidden"> {who} on {teamLabel}</span>
					</Button>
				</form>
			{:else}
				<span class="rm">
					<IconButton
						icon="close"
						label={`Remove ${who} from ${teamLabel}`}
						onclick={() => (asking = true)}
					/>
				</span>
			{/if}
		{/if}
	</span>
{:else if !showTeam}
	<span class="none" aria-hidden="true">&ndash;</span>
	<span class="visually-hidden">Not on {teamLabel}</span>
{/if}

<style>
	.cell {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-2);
		min-width: 0;
	}
	.team {
		min-width: 6rem;
		color: var(--ink);
	}
	.src {
		padding: 0 var(--s-2);
		border: 1px solid var(--ln2);
		border-radius: var(--r-sm);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	.none {
		color: var(--ink3, var(--ink2));
		opacity: 0.6;
	}
	.ask {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-2);
	}
	.q {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	/* The close button is a 40px target here (44px under a coarse pointer through --btn-h). */
	.rm {
		--icon-btn: var(--btn-h);
		display: inline-flex;
	}
	.lvl {
		min-height: var(--btn-h);
		padding: 0 var(--s-2);
		border: 1px solid var(--ln2);
		border-radius: var(--r-sm);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.lvl:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 1px;
	}
</style>
