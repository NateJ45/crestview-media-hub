<script lang="ts">
	// Vertical bars, one per item, each labelled with its value (no hunting along an axis).
	// HTML bars on a light grid, so the text stays crisp at any width. Screen readers get
	// the same numbers as a table. `current` marks one bar (this Sunday) with a darker fill.
	type Item = {
		/** Main x label, short: "22". */
		label: string;
		/** Second line under it: "Nov". */
		sub?: string;
		value: number;
		/** Full words for the table: "Sunday, November 22". */
		long?: string;
	};

	let {
		data,
		caption,
		unit = ['item', 'items'],
		max,
		height = 200,
		color = 'var(--sky)',
		current = -1
	}: {
		data: Item[];
		/** What the chart shows, for the table caption. */
		caption: string;
		unit?: [string, string];
		max?: number;
		height?: number;
		color?: string;
		current?: number;
	} = $props();

	function niceMax(v: number): number {
		if (v <= 2) return 2;
		if (v <= 4) return 4;
		const step = v <= 10 ? 2 : v <= 20 ? 5 : 10;
		return Math.ceil(v / step) * step;
	}
	const top = $derived(max ?? niceMax(Math.max(0, ...data.map((d) => d.value))));
	const ticks = $derived([top, top / 2, 0]);
	const words = (n: number) => `${n} ${n === 1 ? unit[0] : unit[1]}`;
</script>

<figure class="bc" style:--h="{height}px" style:--c={color}>
	<div class="plot" aria-hidden="true">
		<div class="grid">
			{#each ticks as t (t)}
				<div class="tick" style:bottom="{(t / top) * 100}%">
					<span>{Number.isInteger(t) ? t : t.toFixed(1)}</span>
				</div>
			{/each}
		</div>
		<div class="cols" style:--n={data.length}>
			{#each data as d, i (i)}
				<div class="col" class:current={i === current} style:--i={i}>
					<span class="val" class:zero={d.value === 0}>{d.value}</span>
					<span class="bar" style:height="{top > 0 ? (d.value / top) * 100 : 0}%"></span>
				</div>
			{/each}
		</div>
	</div>
	<div class="xs" aria-hidden="true" style:--n={data.length}>
		{#each data as d, i (i)}
			<span class="x" class:current={i === current}>
				<strong>{d.label}</strong>{#if d.sub && (i === 0 || d.sub !== data[i - 1].sub)}<small>
						{d.sub}
					</small>{:else if d.sub}<small aria-hidden="true">&nbsp;</small>{/if}
			</span>
		{/each}
	</div>
	<table class="visually-hidden">
		<caption>{caption}</caption>
		<tbody>
			{#each data as d, i (i)}
				<tr>
					<th scope="row">{d.long ?? `${d.label} ${d.sub ?? ''}`}</th><td>{words(d.value)}</td>
				</tr>
			{/each}
		</tbody>
	</table>
</figure>

<style>
	.bc {
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		min-width: 0;
		--axis: 2.25rem;
	}
	.plot {
		position: relative;
		height: var(--h);
		margin-top: var(--s-6);
	}
	.grid {
		position: absolute;
		inset: 0;
	}
	.tick {
		position: absolute;
		left: 0;
		right: 0;
		border-top: 1px solid var(--ln);
	}
	.tick span {
		position: absolute;
		left: 0;
		top: -0.75em;
		width: calc(var(--axis) - 8px);
		font-size: var(--t-sm);
		line-height: 1.5;
		color: var(--ink3);
		text-align: right;
		font-variant-numeric: tabular-nums;
		background: var(--sf);
	}
	.cols,
	.xs {
		display: grid;
		grid-template-columns: repeat(var(--n), minmax(0, 1fr));
		gap: clamp(4px, 1.2vw, 16px);
		margin-left: var(--axis);
	}
	.cols {
		position: absolute;
		inset: 0 0 0 0;
		align-items: end;
	}
	.col {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: flex-end;
		height: 100%;
		min-width: 0;
	}
	.bar {
		display: block;
		width: min(100%, 56px);
		min-height: 3px;
		border-radius: 6px 6px 2px 2px;
		background: color-mix(in srgb, var(--c) 55%, var(--sf));
		transform-origin: bottom;
		animation: grow var(--dur-3) var(--ease-out) both;
		animation-delay: calc(var(--i) * 30ms);
	}
	.current .bar {
		background: var(--c);
	}
	.val {
		font-size: var(--t-sm);
		font-weight: 700;
		line-height: 1.5;
		color: var(--ink);
		font-variant-numeric: tabular-nums;
	}
	.val.zero {
		color: var(--ink3);
		font-weight: 500;
	}
	.x {
		display: flex;
		flex-direction: column;
		align-items: center;
		min-width: 0;
		line-height: 1.25;
		font-variant-numeric: tabular-nums;
	}
	.x strong {
		font-size: var(--t-sm);
		font-weight: 700;
		color: var(--ink);
	}
	.x small {
		font-size: var(--t-sm);
		color: var(--ink3);
	}
	.x.current strong {
		color: var(--acc);
	}
	@keyframes grow {
		from {
			transform: scaleY(0);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.bar {
			animation: none;
		}
	}
</style>
