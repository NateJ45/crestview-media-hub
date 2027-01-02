<script lang="ts">
	// Who is on which team (Roles screen and a team lead's "Your team"): a matrix, one row per
	// person and one column per team (AV, Creative, Youth social while the setting is on,
	// Worship), each cell empty or a level chip. The DataTable gives the sticky head, the
	// aligned columns, 44px rows and, under 720px, a phone row per person with chips; on a phone
	// pressing a row opens a Sheet with every control for that person (level pickers, Remove,
	// Preview), so the phone never carries tiny buttons in a list; from 720px the row's own
	// controls do it all and the row press does nothing. A team the Sheet gives shows a small
	// "Sheet" mark; the section header says once that the Sheet changes those. Filter by team
	// above the table. The person column tags "You" (a lead's own row) and "Not on the Roster"
	// (so Alex and an Alex off the Roster are never mistaken). `onpreview` adds a Preview
	// action on every row (admins): the page fills "What this person sees". `onemails` adds an
	// Emails action (a lead's email holds) and `held` marks rows with an email turned off.
	import { Badge, Button, DataTable, Segmented, Sheet, Toolbar } from '#lib/components/ui/index.js';
	import type { Column } from '#lib/components/ui/index.js';
	import { TEAM_LABELS, type TeamId } from '#lib/teams.js';
	import type { TeamChip, TeamPersonRow } from '#lib/server/teams-screen.js';
	import { onMount } from 'svelte';
	import TeamCell from './TeamCell.svelte';
	import { HOLD_WORDS, holdState } from '#lib/email-holds.js';

	let {
		rows,
		teams,
		levelPicker = false,
		removable = () => true,
		onpreview,
		onemails,
		held = {},
		tagOffRoster = true,
		caption = 'Who is on which team',
		emptyWords = 'Nobody is on a team yet.'
	}: {
		rows: TeamPersonRow[];
		/** The columns, in order. */
		teams: readonly TeamId[];
		/** Admins may move a stored row between Member and Lead. */
		levelPicker?: boolean;
		/** Whether the person looking may remove this stored row (a lead: members only). */
		removable?: (chip: TeamChip) => boolean;
		/** Adds a Preview action to every row (admins): fills "What this person sees". */
		onpreview?: (key: string) => void;
		/** Adds an Emails action to every row: the page opens the person's email switches. */
		onemails?: (row: TeamPersonRow) => void;
		/** Live email holds by row key, for the row's badge. */
		held?: Record<string, readonly string[]>;
		/** Say "Not on the Roster" on rows of people who are not (admins only; a lead never sees it). */
		tagOffRoster?: boolean;
		caption?: string;
		emptyWords?: string;
	} = $props();

	let filter = $state('all');
	const shown = $derived(
		filter === 'all' ? rows : rows.filter((r) => r.teams.some((c) => c.team === filter))
	);
	// A phone row says "Manage" when its Sheet has something to change (a stored team to take off,
	// or a Preview), since the whole row is the way in and the Sheet is where Remove lives.
	const manageable = (r: TeamPersonRow) =>
		!!onpreview || !!onemails || r.teams.some((c) => c.stored && removable(c));
	const holdWord = (r: TeamPersonRow) => {
		const h = holdState(held[r.key] ?? []);
		return h ? HOLD_WORDS[h] : '';
	};
	const chipOf = (r: TeamPersonRow, t: TeamId) => r.teams.find((c) => c.team === t);

	const columns = $derived<Column<TeamPersonRow>[]>([
		{ key: 'person', label: 'Person', type: 'custom', role: 'primary', minWidth: '13rem' },
		...teams.map((t): Column<TeamPersonRow> => ({
			key: t,
			label: TEAM_LABELS[t],
			type: 'custom',
			role: 'meta',
			minWidth: '11rem',
			phoneHide: (r) => !chipOf(r, t)
		})),
		...(onpreview || onemails
			? [
					{
						key: 'preview',
						label: onpreview ? 'Preview' : 'Emails',
						type: 'actions',
						role: 'hide'
					} satisfies Column<TeamPersonRow>
				]
			: [])
	]);

	// The person whose sheet is open, found again by key after each save so it never goes stale.
	let open = $state(false);
	let activeKey = $state('');
	const active = $derived(rows.find((r) => r.key === activeKey));
	$effect(() => {
		if (open && !active) open = false;
	});
	// The Sheet is for phones only: from 720px every control is in the row (level pickers,
	// Remove, Preview), so a press on the row itself does nothing and the person cell is plain
	// text, not a second way in.
	let phone = $state(false);
	onMount(() => {
		const q = matchMedia('(max-width: 719.98px)');
		const set = () => (phone = q.matches);
		set();
		q.addEventListener('change', set);
		return () => q.removeEventListener('change', set);
	});
	const openSheet = (r: TeamPersonRow) => {
		activeKey = r.key;
		open = true;
	};
</script>

{#snippet cell(r: TeamPersonRow, col: Column<TeamPersonRow>)}
	{#if col.key === 'person'}
		<span class="who">
			<strong>{r.name}</strong>
			{#if r.you}<Badge tone="info">You</Badge>{/if}
			{#if tagOffRoster && !r.onRoster}<Badge>Not on the Roster</Badge>{/if}
			{#if holdWord(r)}
				<Badge tone="warn">{holdWord(r)}</Badge>
			{/if}
			{#if r.sub}<span class="sub">{r.sub}</span>{/if}
			{#if manageable(r)}<span class="phone manage" aria-hidden="true">Manage</span>{/if}
		</span>
	{:else}
		{@const t = col.key as TeamId}
		{@const chip = chipOf(r, t)}
		<span class="wide">
			<TeamCell
				{chip}
				who={r.name}
				teamLabel={TEAM_LABELS[t]}
				{levelPicker}
				removable={chip ? removable(chip) : false}
			/>
		</span>
		{#if chip}
			<span class="phone">
				<Badge tone={chip.level === 'lead' ? 'info' : 'neutral'}>
					{TEAM_LABELS[t]}
					{chip.levelLabel.toLowerCase()}
				</Badge>
				{#if chip.derivedFrom.length}
					<span class="src">
						Schedule<span class="visually-hidden">: {chip.derivedFrom.join(' and ')}</span>
					</span>
				{/if}
			</span>
		{/if}
	{/if}
{/snippet}

{#snippet filters()}
	<Toolbar label="Filter by team">
		{#snippet start()}
			<Segmented
				name="team-filter"
				legend="Show people on"
				bind:value={filter}
				options={[
					{ value: 'all', label: 'Everyone' },
					...teams.map((t) => ({ value: t, label: TEAM_LABELS[t] }))
				]}
			/>
		{/snippet}
	</Toolbar>
{/snippet}

<DataTable
	{columns}
	rows={shown}
	rowKey={(r) => r.key}
	{caption}
	captionHidden={true}
	{cell}
	onrowclick={phone ? openSheet : undefined}
	toolbar={teams.length > 1 ? filters : undefined}
>
	{#snippet actions(r)}
		{#if onemails}
			<Button type="button" variant="quiet" icon="mail" onclick={() => onemails(r)}>
				Emails<span class="visually-hidden"> for {r.name}</span>
			</Button>
		{/if}
		{#if onpreview}
			<Button type="button" variant="quiet" onclick={() => onpreview(r.key)}>
				Preview<span class="visually-hidden"> what {r.name} sees</span>
			</Button>
		{/if}
	{/snippet}
	{#snippet empty()}
		<p class="none">{filter === 'all' ? emptyWords : 'Nobody on that team yet.'}</p>
	{/snippet}
</DataTable>

<Sheet bind:open title={active ? `${active.name}'s teams` : 'Teams'}>
	{#if active}
		<div class="sheet">
			<p class="tags">
				{#if active.you}<Badge tone="info">You</Badge>{/if}
				{#if tagOffRoster && !active.onRoster}<Badge>Not on the Roster</Badge>{/if}
				{#if active.sub}<span class="sub">{active.sub}</span>{/if}
			</p>
			<ul class="lines">
				{#each active.teams as chip (chip.team)}
					<li>
						<TeamCell
							{chip}
							who={active.name}
							teamLabel={TEAM_LABELS[chip.team]}
							{levelPicker}
							removable={removable(chip)}
							showTeam
						/>
					</li>
				{/each}
			</ul>
			{#if onemails}
				<Button
					type="button"
					variant="secondary"
					icon="mail"
					onclick={() => {
						open = false;
						onemails(active);
					}}
				>
					Emails for {active.name}
				</Button>
			{/if}
			{#if onpreview}
				<Button
					type="button"
					variant="secondary"
					onclick={() => {
						open = false;
						onpreview?.(active.key);
					}}
				>
					Preview what {active.name} sees
				</Button>
			{/if}
		</div>
	{/if}
</Sheet>

<style>
	.who {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-2);
		min-width: 0;
		text-align: left;
		overflow-wrap: anywhere;
	}
	.sub {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.none {
		margin: 0;
		padding: var(--s-4);
		color: var(--ink2);
	}
	.phone {
		display: none;
	}
	.manage {
		margin-left: auto;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--acc);
	}
	.src {
		padding: 0 var(--s-2);
		border: 1px solid var(--ln2);
		border-radius: var(--r-sm);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	@media (max-width: 719.98px) {
		.wide {
			display: none;
		}
		.phone {
			display: inline-flex;
		}
	}
	.sheet {
		display: grid;
		gap: var(--s-4);
		justify-items: start;
	}
	.tags {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
	}
	.lines {
		display: grid;
		gap: var(--s-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
</style>
