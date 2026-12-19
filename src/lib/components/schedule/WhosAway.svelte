<script lang="ts">
	// "Who's away" (flow audit 2026-12-11, package 5): the Schedule desk's third view, for a
	// leader planning the month. Sundays down, names across, from the same `away` lists the
	// pickers read (whos-away.ts). From 640px a grid (the first column stays put, the table
	// scrolls sideways on its own); below it one line a Sunday with the names in words. The word
	// "Away" is in every marked cell, never colour alone. Read only: away dates change in a
	// Sunday's panel, as before.
	import { Card, EmptyState, StatusChip, Table } from '#lib/components/ui/index.js';
	import { fmtDay } from '#lib/admin-format.js';
	import { awayMonth, withReasons } from '#lib/whos-away.js';

	let {
		services,
		why = {}
	}: {
		services: { id: string; date: string; away: readonly string[] }[];
		/** The reasons leaders may read, by row id and name. */
		why?: Record<string, Record<string, string>>;
	} = $props();
	const m = $derived(awayMonth(services, why));
</script>

{#if m.people.length === 0}
	<Card>
		<EmptyState title="Nobody is away" icon="calendar" compact>
			No one on the rota has an away date on these Sundays.
		</EmptyState>
	</Card>
{:else}
	<div class="wide">
		<Table caption="Who is away, Sunday by Sunday">
			<thead>
				<tr>
					<th scope="col">Sunday</th>
					{#each m.people as p (p)}
						<th scope="col">{p}</th>
					{/each}
				</tr>
			</thead>
			<tbody>
				{#each m.days as d (d.date)}
					<tr>
						<th scope="row">
							{fmtDay(d.date)}
							<span class="n">{d.away.length ? `${d.away.length} away` : 'All here'}</span>
						</th>
						{#each m.people as p (p)}
							<td>
								{#if d.away.includes(p)}
									<StatusChip state="state-off" label="Away" />
									{#if d.why?.[p]}<span class="n">{d.why[p]}</span>{/if}
								{:else}
									<span class="visually-hidden">Here</span>
								{/if}
							</td>
						{/each}
					</tr>
				{/each}
			</tbody>
		</Table>
	</div>
	<ul class="narrow ui-list" aria-label="Who is away, Sunday by Sunday">
		{#each m.days as d (d.date)}
			<li>
				<strong>{fmtDay(d.date)}</strong>
				<span>{d.away.length ? withReasons(d.away, d.why) : 'Nobody away'}</span>
			</li>
		{/each}
	</ul>
{/if}

<style>
	.n {
		display: block;
		font-size: var(--t-xs);
		font-weight: var(--w-regular);
		color: var(--ink3);
	}
	.narrow {
		display: flex;
		flex-direction: column;
	}
	.narrow li {
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
		min-height: var(--row-list);
		justify-content: center;
		padding: var(--s-2) 0;
		border-bottom: 1px solid var(--ln);
	}
	.narrow span {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.wide {
		display: none;
	}
	@media (min-width: 640px) {
		.wide {
			display: block;
		}
		.narrow {
			display: none;
		}
	}
</style>
