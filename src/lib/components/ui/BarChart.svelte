<script lang="ts">
	// Vertical bars, one per item, each labelled with its value (no hunting along an axis).
	// HTML bars on a light grid, so the text stays crisp at any width. Screen readers get
	// the same numbers as a table. `current` marks one bar (this Sunday) with a darker fill.
	import { chartShape } from './zero.js';

	type Item = {
		/** Main x label, short: "22". */
		label: string;
		/** Second line under it: "Nov". */
		sub?: string;
		value: number;
		/** A second amount stacked on top (open slots over filled ones), drawn hatched. */
		over?: number;
		/** Words above the bar instead of the value: "5/6". */
		text?: string;
		/** Said and tabled instead of the value, where a number would mislead: "none yet". */
		said?: string;
		/** Full words for the table: "Sunday, November 22". */
		long?: string;
		/** This bar's own colour (trained per job uses the job colours). */
		color?: string;
		/**
		 * Stacked segments, bottom first, instead of value and over: each is named for the
		 * table and the key, and drawn hatched when `hatch`. The number above is the total.
		 */
		parts?: { name: string; value: number; color: string; hatch?: boolean }[];
	};

	let {
		data,
		caption,
		unit = ['item', 'items'],
		max,
		height = 200,
		color = 'var(--sky)',
		overColor = 'var(--warn)',
		overUnit,
		solid = false,
		current = -1,
		empty = 'Nothing to show yet.'
	}: {
		data: Item[];
		/** What the chart shows, for the table caption. */
		caption: string;
		unit?: [string, string];
		max?: number;
		height?: number;
		color?: string;
		/** Colour and words for the stacked amount. */
		overColor?: string;
		overUnit?: [string, string];
		/** Every bar in the full colour (no lighter tint for the bars that are not current). */
		solid?: boolean;
		current?: number;
		/** The sentence shown when there is nothing to chart (fewer than two non-zero bars shows a sentence too). */
		empty?: string;
	} = $props();

	function niceMax(v: number): number {
		if (v <= 2) return 2;
		if (v <= 4) return 4;
		const step = v <= 10 ? 2 : v <= 20 ? 5 : 10;
		return Math.ceil(v / step) * step;
	}
	const total = (d: Item) =>
		d.parts ? d.parts.reduce((n, p) => n + p.value, 0) : d.value + (d.over ?? 0);
	const top = $derived(max ?? niceMax(Math.max(0, ...data.map(total))));
	const ticks = $derived([top, top / 2, 0]);
	const words = (n: number, u = unit) => `${n} ${n === 1 ? u[0] : u[1]}`;
	// Hover, focus or tap a bar for its exact numbers in words (the same text a screen reader gets
	// from the focused bar; the table stays in the page as a plain-text version).
	function describe(d: Item): string {
		const what = d.long ?? `${d.label} ${d.sub ?? ''}`.trim();
		if (d.parts)
			return `${what}: ${d.parts.map((p) => `${p.name} ${p.value}`).join(', ') || 'none'}`;
		if (d.said) return `${what}: ${d.said}`;
		return `${what}: ${words(d.value)}${overUnit ? `, ${words(d.over ?? 0, overUnit)}` : ''}`;
	}
	let active = $state(-1);
	// The zero rule: fewer than two non-zero bars is a sentence, not a chart.
	const shape = $derived(chartShape(data.map(total)));
	const lone = $derived(data.find((d) => total(d) > 0));
	const sentence = $derived(shape === 'one' && lone ? `${describe(lone)}.` : empty);
</script>

<figure class="bc" class:solid style:--h="{height}px" style:--c={color} style:--c2={overColor}>
	{#if shape !== 'chart'}
		<p class="none">{sentence}</p>
	{:else}
		<div class="plot">
			<div class="grid" aria-hidden="true">
				{#each ticks as t (t)}
					<div class="tick" style:bottom="{(t / top) * 100}%">
						<span>{Number.isInteger(t) ? t : t.toFixed(1)}</span>
					</div>
				{/each}
			</div>
			<div class="cols" style:--n={data.length}>
				{#each data as d, i (i)}
					<!-- A bar is a labelled image that takes focus, so a keyboard gets the same numbers. -->
					<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
					<div
						class="col"
						class:current={i === current}
						class:active={i === active}
						style:--i={i}
						style:--c={d.color}
						role="img"
						tabindex="0"
						aria-label={describe(d)}
						onpointerenter={() => (active = i)}
						onpointerleave={() => (active = -1)}
						onfocus={() => (active = i)}
						onblur={() => (active = -1)}
					>
						<span class="val" class:zero={total(d) === 0 && !d.text}>{d.text ?? total(d)}</span>
						<!-- Nothing to draw at zero: the number above says it, with no stray line. -->
						{#if d.parts}
							{#each [...d.parts].reverse() as p (p.name)}
								{#if p.value > 0}
									<span
										class="bar seg"
										class:hatch={p.hatch}
										style:height="{(p.value / top) * 100}%"
										style:--c={p.color}
									>
										<!-- A lone segment's number is the total above it: say it once. -->
										{#if p.value / top >= 0.16 && p.value !== total(d)}<span class="segval">
												{p.value}
											</span>{/if}
									</span>
								{/if}
							{/each}
						{:else if d.over}
							<span class="bar over" style:height="{(d.over / top) * 100}%"></span>
						{/if}
						{#if d.value > 0}
							<span class="bar" class:under={!!d.over} style:height="{(d.value / top) * 100}%"
							></span>
						{/if}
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
		<p class="read" aria-hidden="true">{active >= 0 ? describe(data[active]) : ''}</p>
	{/if}
	<table class="visually-hidden" aria-hidden={shape === 'chart' ? 'true' : undefined}>
		<caption>{caption}</caption>
		<tbody>
			{#each data as d, i (i)}
				<tr>
					<th scope="row">{d.long ?? `${d.label} ${d.sub ?? ''}`}</th><td>
						{#if d.said}{d.said}{:else if d.parts}{d.parts
								.map((p) => `${p.name} ${p.value}`)
								.join(', ')}{:else}{words(d.value)}{#if overUnit}, {words(
									d.over ?? 0,
									overUnit
								)}{/if}{/if}
					</td>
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
		isolation: isolate;
		height: var(--h);
		margin-top: var(--s-6);
	}
	/* The plot sits on the card surface with --grid gridlines, like AreaChart (no well). */
	.none {
		margin: 0;
		display: flex;
		align-items: center;
		min-height: calc(var(--h) * 0.4);
		font-size: var(--t-base);
		color: var(--ink2);
		text-align: left;
	}
	.grid {
		position: absolute;
		inset: 0;
	}
	.tick {
		position: absolute;
		left: 0;
		right: 0;
		border-top: 1px solid var(--grid);
	}
	.tick span {
		position: absolute;
		left: 0;
		top: -0.75em;
		width: calc(var(--axis) - 8px);
		font-size: var(--t-sm);
		line-height: var(--lh-body);
		color: var(--ink3);
		text-align: right;
		font-variant-numeric: tabular-nums;
		background: var(--sf);
	}
	.cols,
	.xs {
		display: grid;
		grid-template-columns: repeat(var(--n), minmax(0, 1fr));
		gap: clamp(var(--s-1), 1.2vw, var(--s-4));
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
	.read {
		margin: 0;
		min-height: 1.5em;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ink);
	}
	.col {
		border-radius: var(--r-xs);
		transition: background-color var(--dur-1) var(--press);
	}
	.col.active {
		background: color-mix(in srgb, var(--sky) 10%, transparent);
	}
	.col:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 1px;
	}
	.bar {
		display: block;
		width: min(100%, 56px);
		border-radius: var(--r-xs) var(--r-xs) var(--r-hair) var(--r-hair);
		background: color-mix(in srgb, var(--c) 55%, var(--sf));
		transform-origin: bottom;
		animation: grow var(--dur-3) var(--ease-out) both;
		transition: height var(--dur-move) var(--ease-out);
		animation-delay: calc(var(--i) * 30ms);
	}
	.current .bar,
	.solid .bar {
		background: var(--c);
	}
	/* Stacked segments: a small chip carries each number, so it reads on any fill. */
	.bar.seg,
	.solid .bar.seg {
		display: flex;
		align-items: center;
		justify-content: center;
		border-radius: var(--r-hair);
		background: var(--c);
		margin-bottom: 1px;
	}
	.bar.seg.hatch,
	.solid .bar.seg.hatch {
		background: repeating-linear-gradient(
			135deg,
			var(--c) 0 4px,
			color-mix(in srgb, var(--c) 30%, var(--sf)) 4px 8px
		);
	}
	.segval {
		padding: 0 var(--s-1);
		border-radius: var(--r-hair);
		background: var(--sf);
		color: var(--ink);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		line-height: var(--lh-body);
		font-variant-numeric: tabular-nums;
	}
	.bar.under {
		border-radius: var(--r-hair);
	}
	/* The stacked amount: hatched, so it reads as "missing" without leaning on colour alone. */
	.bar.over,
	.solid .bar.over,
	.current .bar.over {
		margin-bottom: var(--s-h);
		background: repeating-linear-gradient(
			135deg,
			var(--c2) 0 4px,
			color-mix(in srgb, var(--c2) 30%, var(--sf)) 4px 8px
		);
	}
	.val {
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		line-height: var(--lh-body);
		color: var(--ink);
		font-variant-numeric: tabular-nums;
	}
	.val.zero {
		color: var(--ink3);
		font-weight: var(--w-medium);
	}
	.x {
		display: flex;
		flex-direction: column;
		align-items: center;
		min-width: 0;
		line-height: var(--lh-head);
		font-variant-numeric: tabular-nums;
	}
	.x strong {
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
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
			transition: none;
		}
	}
	/* Dashboards build in (DESIGN.md): the first visit grows the bars from the baseline in turn
	   after the card rises; later visits draw them at once. */
	:global(html[data-build='in']) .bar {
		animation: grow var(--build-draw) var(--ease-out) backwards;
		animation-delay: calc(var(--bd, 0ms) + var(--build-data) + var(--i) * 40ms);
	}
	:global(html[data-build='still']) .bar {
		animation: none;
	}
</style>
