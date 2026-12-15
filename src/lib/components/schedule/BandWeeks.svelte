<script lang="ts">
	// The Band choice on Many weeks (?team=worship): the band's next eight Sundays, a card each,
	// every seat by first name or an "Open" chip (dashed, words first, never red). Your own seat
	// says "(you)". The date heads each card and opens that day's service page. Cards fill the
	// width in a grid on a desktop and stack by date on a phone (`EndSquareGrid`). Nothing private:
	// no surnames, no contacts, no away dates, no answers (`bandRotaByFirst`). Read only; the band
	// desk is where a leader changes a seat.
	import { Card, EmptyState, StatusChip } from '#lib/components/ui/index.js';
	import EndSquareGrid from '#lib/components/team/EndSquareGrid.svelte';
	import { positionName, serviceWords } from '#lib/components/band/band-format.js';
	import { fmtDay } from '#lib/admin-format.js';
	import type { ManyWeeksData } from '#lib/server/many-weeks.js';

	let {
		band,
		dateHref
	}: {
		band: NonNullable<Awaited<NonNullable<ManyWeeksData['band']>>>;
		dateHref: (date: string) => string;
	} = $props();

	const openCount = (seats: { first: string }[]) => seats.filter((x) => !x.first).length;
</script>

{#if band.services.length === 0}
	<EmptyState title="No band Sundays yet" icon="calendar">
		The worship leader sets these up. They show here once they do.
	</EmptyState>
{:else}
	<p class="fine">The band for the next eight Sundays, by first name.</p>
	<EndSquareGrid label="The band, Sunday by Sunday">
		{#each band.services as s (s.key)}
			{@const open = openCount(s.seats)}
			<Card
				title={fmtDay(s.date)}
				figure={open ? `${open} open` : undefined}
				level={3}
				link={{ href: dateHref(s.date), label: 'Open this service' }}
			>
				<p class="kind">{serviceWords(s.kind, s.name)}</p>
				<ul class="seats">
					{#each s.seats as x, i (x.positionId + i)}
						<li>
							<span class="dim">{positionName(band.positions, x.positionId)}</span>
							{#if x.first}
								<span class:you={x.mine}>{x.first}{x.mine ? ' (you)' : ''}</span>
							{:else}
								<span><StatusChip state="state-needed" variant="dashed" label="Open" /></span>
							{/if}
						</li>
					{/each}
				</ul>
			</Card>
		{/each}
	</EndSquareGrid>
{/if}

<style>
	.seats {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.seats li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		min-height: var(--row-table);
		padding-block: var(--s-1);
	}
	.seats li + li {
		border-top: 1px solid var(--ln);
	}
	.dim,
	.kind {
		color: var(--ink2);
	}
	.kind {
		margin: 0 0 var(--s-1);
		font-size: var(--t-sm);
	}
	.you {
		font-weight: var(--w-semi);
	}
</style>
