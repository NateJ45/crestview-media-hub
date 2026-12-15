<script lang="ts">
	// "Which Sunday do you want to give?" on the swap page: one card a Sunday you hold a job on
	// (date tile, the day in words, the jobs), each a link that swaps the page to that Sunday.
	// The picked one carries the accent ring and the word "Giving". Cards share one width, so
	// the row reads as a set (DESIGN.md "Swap a Sunday").
	import Icon from '#lib/components/Icon.svelte';
	import { dateTile, dayDate } from '#lib/team.js';
	import DateTile from './DateTile.svelte';

	let {
		days,
		picked,
		tour
	}: {
		days: { id: string; date: string; jobs: string[] }[];
		picked: string;
		tour?: string;
	} = $props();
</script>

<nav class="days" aria-label="Which of your Sundays" data-tour={tour}>
	{#each days as d (d.id)}
		<a
			class="day"
			class:on={d.id === picked}
			href="/my/swap?id={encodeURIComponent(d.id)}"
			aria-current={d.id === picked ? 'true' : undefined}
			data-sveltekit-replacestate
			data-sveltekit-noscroll
		>
			<DateTile date={d.date} />
			<span class="txt">
				<span class="visually-hidden">{dayDate(d.date)}: </span>
				<strong>{d.jobs.join(', ')}</strong>
				{#if d.id === picked}
					<span class="mark"><Icon name="check" size={16} stroke={2.6} /> Giving this one</span>
				{:else}
					<span class="sub">{dateTile(d.date).weekday}</span>
				{/if}
			</span>
		</a>
	{/each}
</nav>

<style>
	.days {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--s-2);
	}
	.day {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-width: 0;
		padding: var(--s-2) var(--s-3) var(--s-2) var(--s-2);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--ring);
		color: inherit;
		text-decoration: none;
		transition:
			background-color var(--dur-1) var(--press),
			box-shadow var(--dur-1) var(--press);
	}
	.txt strong {
		font-weight: var(--w-regular);
	}
	.on strong {
		font-weight: var(--w-semi);
	}
	.on {
		background: var(--accbg);
		box-shadow: var(--ring-acc);
	}
	.txt {
		display: grid;
		gap: var(--s-h);
		min-width: 0;
		flex: 1;
	}
	/* Two across; an odd last Sunday takes the whole row, so the set ends square. */
	.day:last-child:nth-child(odd) {
		grid-column: 1 / -1;
	}
	@media (max-width: 479.98px) {
		.days {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	.sub {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.mark {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		color: var(--acc);
		font-size: var(--t-sm);
	}
	@media (hover: hover) {
		.day:not(.on):hover {
			box-shadow: var(--ring-2);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.day {
			transition: none;
		}
	}
</style>
