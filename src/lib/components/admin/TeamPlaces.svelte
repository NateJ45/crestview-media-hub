<script lang="ts">
	// One team's places on "Who's on" (docs/DESIGN.md "Rota setup"): a card per date, a row per place
	// with its person picked in the row. Saves as it is chosen; a refusal keeps the choice.
	import type { CellEdits } from '#lib/admin-cells.svelte.js';
	import { fmtDay } from '#lib/admin-format.js';
	import { cellKey } from '#lib/admin-info.js';
	import { AutoGrid, Button, Card, EmptyState, Menu } from '#lib/components/ui/index.js';
	import type { teamSeatDays } from '#lib/server/team-seats.js';
	import RecordAnswer from '#lib/components/service/RecordAnswer.svelte';
	import EditCell from './EditCell.svelte';

	interface Props {
		team: Awaited<ReturnType<typeof teamSeatDays>>;
		edits: CellEdits;
		/** The date a place is being added to. */
		busy: string;
		add: (id: string, seat: string) => void;
	}
	let { team: t, edits, busy, add }: Props = $props();

	const figure = (seats: { person: string }[]) => {
		const open = seats.filter((s) => !s.person).length;
		return !seats.length ? '' : open ? `${open} needed` : 'Every place filled';
	};
</script>

{#if !t.jobs}
	<EmptyState title="No jobs yet">
		Add this team's jobs first. Then people can be put on dates.
		{#snippet action()}
			<Button href="/admin/setup/jobs" variant="secondary">Add a job</Button>
		{/snippet}
	</EmptyState>
{:else}
	{#if t.unseen.length}
		<p class="note">
			Not in the lists yet: {t.unseen.join(', ')}. The Roster has no email for them, so they cannot
			sign in to see a date. An admin can add one.
		</p>
	{:else if !t.anyone}
		<p class="note">
			Nobody is marked as trained yet. Mark who can do each job on <a href="/admin/setup/jobs">
				Jobs
			</a>, and they show in the lists here.
		</p>
	{/if}
	<AutoGrid min="20rem">
		{#each t.days as d (d.id)}
			{@const day = fmtDay(d.date)}
			<Card title={day} figure={figure(d.seats)} pad="flush">
				{#if d.note}<p class="none">{d.note}</p>{/if}
				{#if d.seats.length}
					<ul>
						{#each d.seats as s (s.slot)}
							<li>
								<span class="what">
									<span class="job">{s.job}</span>
									<span class="when">
										{s.when}{s.person ? (s.yes ? ', said yes' : ', not answered') : ''}{s.busy
											? ', busy that day'
											: ''}{s.saidNo ? `, ${s.saidNo} can't` : ''}
									</span>
								</span>
								<EditCell
									{edits}
									key={cellKey.slot(d.id, s.slot)}
									server={s.person}
									action="?/slot"
									label="{s.job}, {s.when}, {day}{d.note ? `, ${d.note}` : ''}"
									fields={{ id: d.id, slot: s.slot }}
									options={s.options}
									needed
									shownValue={(v) => v || 'Needed'}
									autosave
								/>
								{#if s.record}
									{@const who = s.person || s.saidNo}
									<div class="said">
										<RecordAnswer
											fold
											name={who.split(/\s+/)[0]}
											answer={s.saidNo ? 'no' : s.yes ? 'yes' : ''}
											kind="own"
											fields={{ id: d.id, slot: s.slot, person: who }}
											info={s.record}
											path="/my/schedule/{d.date.slice(0, 10)}"
										/>
									</div>
								{/if}
							</li>
						{/each}
					</ul>
				{:else}
					<p class="none">No places on this date yet.</p>
				{/if}
				{#if d.add.length}
					<div class="foot">
						<Menu
							label={busy === d.id ? 'Adding' : 'Add a place'}
							align="start"
							items={d.add.map((a) => ({
								label: a.label,
								onselect: () => add(d.id, a.value)
							}))}
						/>
					</div>
				{/if}
			</Card>
		{/each}
	</AutoGrid>
{/if}

<style>
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr);
		align-items: center;
		gap: var(--s-3);
		padding: var(--s-2) var(--card-pad, var(--s-4));
		border-bottom: 1px solid var(--ln);
	}
	.what {
		display: grid;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.said {
		grid-column: 1 / -1;
	}
	.when,
	.none,
	.note {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.none {
		margin: 0;
		padding: var(--s-3) var(--card-pad, var(--s-4)) 0;
	}
	.note {
		margin: 0 0 var(--s-4);
	}
	.foot {
		padding: var(--s-3) var(--card-pad, var(--s-4));
	}
</style>
