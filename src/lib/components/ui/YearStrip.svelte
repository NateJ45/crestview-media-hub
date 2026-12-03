<script lang="ts">
	// One block per service day of the year, in date order: served (solid), ahead with a job
	// (outlined, tinted), away (hatched) and not on (quiet). Shape and fill differ as well as
	// colour, a legend names each one, and every block carries its words for screen readers.
	// Wraps to as many rows as the width needs; nothing scrolls sideways.
	import { YEAR_STATE_WORDS, type YearDay, type YearState } from '#lib/my-year.js';

	let {
		days,
		label,
		today
	}: {
		days: YearDay[];
		/** The list's accessible name, e.g. "Your service days in 2026". */
		label: string;
		/** yyyy-MM-dd: the first day from here gets a "next" marker. */
		today?: string;
	} = $props();

	const STATES: YearState[] = ['served', 'ahead', 'away', 'off'];
	const used = $derived(STATES.filter((s) => days.some((d) => d.state === s)));
	const nextIndex = $derived(today ? days.findIndex((d) => d.date >= today) : -1);
	const words = (iso: string) =>
		new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', {
			month: 'short',
			day: 'numeric',
			timeZone: 'UTC'
		});
</script>

<div class="ys">
	<ol class="strip" aria-label={label}>
		{#each days as d, i (d.date)}
			<li
				class="b {d.state}"
				class:next={i === nextIndex}
				style:--i={Math.min(i, 60)}
				title="{words(d.date)}: {YEAR_STATE_WORDS[d.state]}"
			>
				<span class="visually-hidden">
					{words(d.date)}: {YEAR_STATE_WORDS[d.state]}{i === nextIndex ? ', the next one' : ''}
				</span>
			</li>
		{/each}
	</ol>
	{#if used.length}
		<ul class="legend" aria-label="Key">
			{#each used as s (s)}
				<li><span class="b sw {s}" aria-hidden="true"></span>{YEAR_STATE_WORDS[s]}</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.ys {
		display: grid;
		gap: var(--s-3);
		min-width: 0;
	}
	.strip {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1);
	}
	.b {
		inline-size: 12px;
		block-size: 26px;
		border-radius: var(--r-hair);
		box-sizing: border-box;
	}
	.strip .b {
		animation: ys-in var(--dur-2) var(--ease-out) both;
		animation-delay: calc(var(--i) * 6ms);
	}
	.served {
		background: var(--sky);
	}
	.ahead {
		background: var(--skybg);
		border: 2px solid var(--sky);
	}
	.away {
		background: repeating-linear-gradient(135deg, var(--ink3) 0 2px, transparent 2px 5px);
		border: 1px solid var(--ink3);
	}
	.off {
		background: var(--sf2);
		border: 1px solid var(--ln2);
	}
	.next {
		outline: 2px solid var(--ink);
		outline-offset: 2px;
	}
	.legend {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2) var(--s-4);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.legend li {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
	}
	.sw {
		block-size: 16px;
	}
	@keyframes ys-in {
		from {
			opacity: 0;
			transform: translateY(4px);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.strip .b {
			animation: none;
		}
	}
</style>
