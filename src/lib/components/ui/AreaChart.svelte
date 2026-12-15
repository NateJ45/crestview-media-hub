<script lang="ts">
	// A line with a soft area under it, for one value over time (how full each Sunday is).
	// The SVG stretches to the card; dots, labels and the axis are HTML so text stays crisp.
	// Points sit in columns like BarChart's, so the two line up when stacked. Screen
	// readers get the numbers as a table.
	import { chartShape } from './zero.js';

	type Point = { label: string; sub?: string; value: number; long?: string };

	let {
		data,
		caption,
		max = 100,
		format = (v: number) => `${v}%`,
		tick,
		height = 180,
		color = 'var(--sky)',
		current = -1,
		empty = 'Nothing to show yet.'
	}: {
		data: Point[];
		caption: string;
		max?: number;
		format?: (v: number) => string;
		/** The axis numbers when they should be shorter than the written values (no unit). */
		tick?: (v: number) => string;
		height?: number;
		color?: string;
		current?: number;
		/** The sentence shown when there is nothing to chart (fewer than two non-zero points shows a sentence too). */
		empty?: string;
	} = $props();

	const uid = $props.id();
	const gid = `ac-fill-${uid}`;
	const n = $derived(Math.max(1, data.length));
	const xs = $derived(data.map((_, i) => ((i + 0.5) / n) * 100));
	const ys = $derived(data.map((d) => 100 - (Math.min(max, Math.max(0, d.value)) / max) * 100));
	const line = $derived(
		xs.map((x, i) => `${i ? 'L' : 'M'}${x.toFixed(2)},${ys[i].toFixed(2)}`).join('')
	);
	const area = $derived(
		data.length ? `${line}L${xs.at(-1)!.toFixed(2)},100L${xs[0].toFixed(2)},100Z` : ''
	);
	const ticks = $derived([max, max / 2, 0]);
	// Values are written on the current point and the lowest one; the axis reads the rest.
	const low = $derived(data.reduce((m, d, i) => (m < 0 || d.value < data[m].value ? i : m), -1));
	// The zero rule: fewer than two non-zero points is a sentence, not a chart.
	const shape = $derived(chartShape(data.map((d) => d.value)));
	const lone = $derived(data.find((d) => d.value > 0));
	const sentence = $derived(
		shape === 'one' && lone
			? `${lone.long ?? `${lone.label} ${lone.sub ?? ''}`.trim()}: ${format(lone.value)}.`
			: empty
	);
</script>

<figure class="ac" style:--h="{height}px" style:--c={color}>
	{#if shape !== 'chart'}
		<p class="none">{sentence}</p>
	{:else}
		<div class="plot" aria-hidden="true">
			{#each ticks as t (t)}
				<div class="tick" style:bottom="{(t / max) * 100}%"><span>{(tick ?? format)(t)}</span></div>
			{/each}
			<div class="draw">
				<svg viewBox="0 0 100 100" preserveAspectRatio="none" focusable="false">
					<defs>
						<linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
							<stop offset="0" stop-color="var(--c)" stop-opacity="0.12" />
							<stop offset="1" stop-color="var(--c)" stop-opacity="0" />
						</linearGradient>
					</defs>
					<path class="area" d={area} fill="url(#{gid})" />
					<path class="line" d={line} />
				</svg>
				{#each data as d, i (i)}
					<span
						class="dot"
						class:current={i === current}
						class:low={i === low}
						style:left="{xs[i]}%"
						style:top="{ys[i]}%"
						style:--i={i}
						style:--x={xs[i] / 100}
					>
						<span class="val">{format(d.value)}</span>
					</span>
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
	{/if}
	<table class="visually-hidden">
		<caption>{caption}</caption>
		<tbody>
			{#each data as d, i (i)}
				<tr>
					<th scope="row">{d.long ?? `${d.label} ${d.sub ?? ''}`}</th><td>{format(d.value)}</td>
				</tr>
			{/each}
		</tbody>
	</table>
</figure>

<style>
	.ac {
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		min-width: 0;
		container-type: inline-size;
		--axis: 3rem;
	}
	.plot {
		position: relative;
		isolation: isolate;
		height: var(--h);
		margin-top: var(--s-6);
	}
	/* The plot sits on the card surface (no well): gridlines and a soft vertical fill, like Mixpanel and
	   Origin. BarChart matches. */
	.none {
		margin: 0;
		display: flex;
		align-items: center;
		min-height: calc(var(--h) * 0.4);
		font-size: var(--t-base);
		color: var(--ink2);
		text-align: left;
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
	.draw {
		position: absolute;
		inset: 0 0 0 var(--axis);
	}
	svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		overflow: visible;
	}
	.area {
		animation: fade var(--dur-3) var(--ease-out) both;
	}
	.line {
		fill: none;
		stroke: var(--c);
		stroke-width: 2.5;
		stroke-linejoin: round;
		stroke-linecap: round;
		vector-effect: non-scaling-stroke;
	}
	.dot {
		position: absolute;
		width: 10px;
		height: 10px;
		margin: -5px 0 0 -5px; /* raw-ok: centres a 10px dot */
		border-radius: 50%;
		background: var(--sf);
		box-shadow: 0 0 0 2.5px var(--c); /* raw-ok: ring in the --c colour */
		animation: fade var(--dur-3) var(--ease-out) both;
		animation-delay: calc(var(--i) * 30ms);
	}
	.dot.current {
		background: var(--c);
	}
	.val {
		position: absolute;
		bottom: var(--s-3);
		left: 50%;
		transform: translateX(-50%);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		line-height: var(--lh-body);
		color: var(--ink);
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}
	.xs {
		display: grid;
		grid-template-columns: repeat(var(--n), minmax(0, 1fr));
		margin-left: var(--axis);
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
	@keyframes fade {
		from {
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.area,
		.dot {
			animation: none;
		}
	}
	/* Dashboards build in (DESIGN.md): the first visit draws the line and its fill from the left
	   after the card rises (a clip, so the stroke keeps its width), and each point lands as the
	   line reaches it; later visits draw it all at once. */
	:global(html[data-build='in']) svg {
		animation: draw var(--build-draw) var(--ease-out) backwards;
		animation-delay: calc(var(--bd, 0ms) + var(--build-data));
	}
	:global(html[data-build='in']) .area {
		animation: none;
	}
	:global(html[data-build='in']) .dot {
		animation: land var(--dur-2) var(--ease-out) backwards;
		animation-delay: calc(
			var(--bd, 0ms) + var(--build-data) + var(--x, 0) * var(--build-draw) * 0.7
		);
	}
	:global(html[data-build='still']) :is(svg, .area, .dot) {
		animation: none;
	}
	@keyframes draw {
		from {
			clip-path: inset(-12px 100% -12px -12px);
		}
		to {
			clip-path: inset(-12px -12px -12px -12px);
		}
	}
	@keyframes land {
		from {
			opacity: 0;
			scale: 0.4;
		}
	}
	.dot:not(.current):not(.low) .val {
		display: none;
	}
</style>
