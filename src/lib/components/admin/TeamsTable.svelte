<script lang="ts">
	// Who is on which team (Roles screen and a team lead's "Your team"): one row per person,
	// each team as a line with its level in words. A team the Sheet gives (AV, Creative from the
	// Training tab or the schedule) says where it comes from and has no button: change the Sheet
	// to change it. A stored team has a level picker (admins only) and "Remove", which asks
	// once in place ("Take Sam off Creative?") and then archives; nothing is deleted. Posts to
	// the page's own `?/teamLevel` and `?/teamRemove` actions.
	import { enhance } from '$app/forms';
	import { Button } from '#lib/components/ui/index.js';
	import { levelsOf, LEVEL_LABELS, type TeamLevel } from '#lib/teams.js';
	import type { TeamChip, TeamPersonRow } from '#lib/server/teams-screen.js';

	let {
		rows,
		levelPicker = false,
		removable = () => true,
		empty = 'Nobody is on a team yet.'
	}: {
		rows: TeamPersonRow[];
		/** Admins may move a stored row between Member and Lead. */
		levelPicker?: boolean;
		/** Whether this stored row may be removed by the person looking (a lead: members only). */
		removable?: (chip: TeamChip) => boolean;
		empty?: string;
	} = $props();

	let asking = $state<number | null>(null);
	let busy = $state(false);
	const done = () => {
		busy = true;
		return async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
			await update({ reset: false });
			asking = null;
			busy = false;
		};
	};
	const submitOnChange = (e: Event) => (e.currentTarget as HTMLSelectElement).form?.requestSubmit();
</script>

{#if rows.length === 0}
	<p class="empty">{empty}</p>
{:else}
	<ul class="people">
		{#each rows as r (r.key)}
			<li class="person">
				<div class="who">
					<strong>{r.name}</strong>
					{#if r.sub}<span class="sub">{r.sub}</span>{:else if !r.onRoster}<span class="sub">
							Not on the Roster
						</span>{/if}
				</div>
				<ul class="teams">
					{#each r.teams as c (c.team)}
						<li class="team">
							<span class="label">
								{c.teamLabel}
								<span class="level">{c.levelLabel}</span>
							</span>
							{#if c.derivedFrom.length}
								<span class="from">{c.derivedFrom.join(' and ')}</span>
							{/if}
							{#if c.stored}
								<span class="acts">
									{#if levelPicker && levelsOf(c.team).length > 1}
										<form method="POST" action="?/teamLevel" use:enhance={done}>
											<input type="hidden" name="id" value={c.stored.id} />
											<select
												name="level"
												class="lvl"
												aria-label={`Level of ${r.name} on ${c.teamLabel}`}
												value={c.stored.level}
												disabled={busy}
												onchange={submitOnChange}
											>
												{#each levelsOf(c.team) as l (l)}
													<option value={l}>{LEVEL_LABELS[l as TeamLevel]}</option>
												{/each}
											</select>
										</form>
									{/if}
									{#if removable(c)}
										{#if asking === c.stored.id}
											<form method="POST" action="?/teamRemove" use:enhance={done} class="ask">
												<input type="hidden" name="id" value={c.stored.id} />
												<span>Take {r.name} off {c.teamLabel}?</span>
												<Button type="submit" variant="quiet" disabled={busy}>Yes, remove</Button>
												<Button type="button" variant="quiet" onclick={() => (asking = null)}>
													Keep
												</Button>
											</form>
										{:else}
											<Button
												type="button"
												variant="quiet"
												onclick={() => (asking = c.stored?.id ?? null)}
											>
												Remove<span class="visually-hidden"> {r.name} from {c.teamLabel}</span>
											</Button>
										{/if}
									{/if}
								</span>
							{:else}
								<span class="from sheet">Change the Sheet to change this.</span>
							{/if}
						</li>
					{/each}
				</ul>
			</li>
		{/each}
	</ul>
{/if}

<style>
	.empty {
		margin: 0;
		color: var(--ink2);
	}
	.people,
	.teams {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.people {
		border: 1px solid var(--ln);
		border-radius: var(--r-md);
		background: var(--sf);
	}
	.person {
		display: grid;
		gap: var(--s-2) var(--s-5);
		padding: var(--s-3) var(--s-4);
		border-top: 1px solid var(--ln);
		min-width: 0;
	}
	.person:first-child {
		border-top: 0;
	}
	@media (min-width: 720px) {
		.person {
			grid-template-columns: minmax(10rem, 14rem) minmax(0, 1fr);
		}
	}
	.who {
		display: grid;
		align-content: start;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.sub {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.teams {
		gap: var(--s-2);
	}
	.team {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-4);
		min-height: 44px;
		min-width: 0;
	}
	.label {
		font-weight: 600;
		color: var(--ink);
	}
	.level {
		margin-left: var(--s-2);
		padding: 0 var(--s-2);
		border-radius: var(--r-sm);
		background: var(--sf2);
		font-size: var(--t-sm);
		font-weight: 600;
		color: var(--ink2);
	}
	.from {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.acts {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-3);
		margin-left: auto;
	}
	.ask {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-3);
	}
	.lvl {
		min-height: var(--btn-h);
		padding: 0 var(--s-3);
		border: 1px solid var(--ln2);
		border-radius: var(--r-sm);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
	}
	.lvl:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 1px;
	}
</style>
