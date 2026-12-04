<script lang="ts">
	// Coverage for the next Sundays, one cell each: how many of the jobs are filled, in a number
	// ("4/6"), a short word ("Full", "2 open") and a bar that fills. Each cell is a link to that
	// Sunday on the Schedule. Open is amber, never red; the word carries it as well as the colour.
	// The text version of every cell is its link's name. All the Sundays sit on one row from 640px.
	import { coverageCells, coverageWords, type CoverageCell } from '#lib/chart-data.js';

	let {
		weeks,
		day
	}: {
		weeks: { date: string; needed: number; filled: number; open: number }[];
		/** "Dec 6" for a date, from the page's own formatter. */
		day: (iso: string) => string;
	} = $props();
	const cells = $derived(coverageCells(weeks));
	const word = (c: CoverageCell) => (c.state === 'full' ? 'Full' : `${c.open} open`);
</script>

<ol class="strip" style:--n={cells.length} aria-label="Jobs filled on each of the next Sundays">
	{#each cells as c, i (c.date)}
		<li style:--i={i}>
			<!-- Named by the words on it plus hidden joins, never an aria-label, so what a voice
			     user sees is in its name (WCAG 2.5.3): "Dec 6: 5/6 jobs filled, 1 open. ..." -->
			<a class="cell {c.state}" href="/admin/schedule#week-{c.date}" title={coverageWords(c)}>
				<span class="d">{day(c.date)}</span><span class="visually-hidden">: </span>
				<span class="bar" aria-hidden="true">
					<span class="fill" style:height="{Math.round(c.fraction * 100)}%"></span>
				</span>
				<span class="n">{c.filled}/{c.needed}</span><span class="visually-hidden">
					jobs filled,
				</span>
				<span class="w">{word(c)}</span><span class="visually-hidden">
					. Open this Sunday on the Schedule.
				</span>
			</a>
		</li>
	{/each}
</ol>

<style>
	.strip {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		/* One row of equal cells from 640px, however many Sundays (no lone cell on a second row);
		   four across on a phone. */
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: var(--s-2);
	}
	@media (min-width: 640px) {
		.strip {
			grid-template-columns: repeat(var(--n, 8), minmax(0, 1fr));
		}
	}
	.cell {
		display: grid;
		justify-items: center;
		gap: var(--s-1);
		padding: var(--s-2) var(--s-1);
		border-radius: var(--r-sm);
		background: var(--sf2);
		color: var(--ink);
		text-decoration: none;
		min-height: var(--tap);
		transition:
			background-color var(--dur-1) var(--press),
			transform var(--dur-1) var(--press);
	}
	.d {
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
	}
	.bar {
		position: relative;
		width: 100%;
		max-width: 44px;
		height: 72px;
		border-radius: var(--r-xs);
		background: color-mix(in srgb, var(--warn) 22%, var(--sf));
		overflow: hidden;
		display: flex;
		align-items: flex-end;
	}
	.full .bar {
		background: var(--sf);
	}
	.fill {
		display: block;
		width: 100%;
		background: var(--sky);
		transform-origin: bottom;
		animation: rise var(--dur-3) var(--ease-out) both;
		transition: height var(--dur-move) var(--ease-out);
		animation-delay: calc(var(--i, 0) * 30ms);
	}
	/* Still open shows as stripes on the empty part too, so it never leans on amber alone. */
	.open .bar::before,
	.empty .bar::before {
		content: '';
		position: absolute;
		inset: 0;
		background: repeating-linear-gradient(
			135deg,
			transparent 0 4px,
			color-mix(in srgb, var(--warn) 45%, transparent) 4px 6px
		);
	}
	.fill {
		position: relative;
		z-index: 1;
	}
	.n {
		font-weight: var(--w-bold);
		font-family: var(--font-num);
		font-variant-numeric: tabular-nums;
	}
	.w {
		font-size: var(--t-xs);
		color: var(--ink2);
	}
	.full .w {
		color: var(--ok);
		font-weight: var(--w-semi);
	}
	.cell:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 2px;
	}
	@media (hover: hover) {
		.cell:hover {
			background: var(--skybg);
		}
	}
	.cell:active {
		transform: scale(0.98);
	}
	@keyframes rise {
		from {
			transform: scaleY(0);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.fill {
			animation: none;
			transition: none;
		}
		.cell {
			transition: none;
		}
	}
</style>
