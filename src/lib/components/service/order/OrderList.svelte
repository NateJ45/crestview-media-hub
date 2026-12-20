<script lang="ts">
	// An order of service as everyone reads it (DESIGN.md "The order list"): the service page for a
	// volunteer, "As the team sees it" for a leader, and the live page. The editor draws the same
	// lines with its controls (OrderEditor). With `onopen` a line opens the item beside the list.
	import OrderCells from './OrderCells.svelte';
	import { colsOf, gridStyle, startsSection, type OrderLine } from '#lib/order-rows.js';
	import type { MusicView } from '#lib/music.js';
	import type { JobTone } from '#lib/team.js';

	let {
		lines,
		label,
		total = '',
		mine = [],
		late = [],
		music = {},
		openId = null,
		onopen
	}: {
		lines: OrderLine[];
		/** "Order of service, Contemporary, 9:00 am". */
		label: string;
		/** "1 h 4 min, ending about 10:04 am". */
		total?: string;
		mine?: JobTone[];
		/** Items changed late. */
		late?: string[];
		/** The music on each item, by its id. */
		music?: Record<string, MusicView[]>;
		openId?: string | null;
		onopen?: (id: string) => void;
	} = $props();

	const cols = $derived(colsOf(lines));
</script>

<div class="wrap" style={gridStyle(cols)}>
	{#if cols.length || cols.who || cols.notes}<div class="cols" aria-hidden="true">
			<OrderCells {cols} />
		</div>{/if}
	<ol aria-label={label}>
		{#each lines as line, i (line.id)}
			<li id="item-{line.n}">
				{#if startsSection(lines, i)}<p class="sec">{line.section}</p>{/if}
				{#if onopen}
					<button
						type="button"
						class="row hit"
						class:open={openId === line.id}
						aria-current={openId === line.id ? 'true' : undefined}
						data-row={line.id}
						data-tour={i === 0 ? 'order-item' : undefined}
						onclick={() => onopen(line.id)}
					>
						<OrderCells
							{line}
							{cols}
							{mine}
							music={music[line.id]?.length}
							late={late.includes(line.id)}
						/>
					</button>
				{:else}
					<div class="row"><OrderCells {line} {cols} {mine} late={late.includes(line.id)} /></div>
				{/if}
			</li>
		{/each}
	</ol>
	{#if total}<p class="total">Total {total}</p>{/if}
</div>

<style>
	.wrap {
		container: order-list / inline-size;
		display: grid;
		min-width: 0;
	}
	.cols {
		padding: 0 var(--s-2) var(--s-2);
		border-bottom: 1px solid var(--ln);
	}
	@container order-list (max-width: 479.98px) {
		.cols {
			display: none;
		}
	}
	ol {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		min-width: 0;
		scroll-margin-block: 30vh;
	}
	.sec {
		margin: 0;
		padding: var(--s-4) var(--s-2) var(--s-1);
		border-bottom: 1px solid var(--ln);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
	.row {
		display: flex;
		align-items: center;
		width: 100%;
		min-height: var(--row-list);
		padding: var(--s-2);
		border: 0;
		border-bottom: 1px solid var(--ln);
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
	}
	li:target .row {
		background: var(--accbg);
	}
	.hit {
		cursor: pointer;
		transition: background-color var(--dur-1) var(--ease-out);
	}
	.hit:hover {
		background: var(--sf2);
	}
	.hit.open {
		background: var(--accbg);
	}
	.hit:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: calc(var(--ring-w-2) * -1);
	}
	.total {
		margin: 0;
		padding: var(--s-3) var(--s-2) 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
	}
	@media (prefers-reduced-motion: reduce) {
		.hit {
			transition: none;
		}
	}
</style>
