<script lang="ts">
	// A table from the planner's documents (docs/DESIGN.md "The planner's document"): the
	// blocking chart, or any Word table in a document. The first column names the row and carries
	// the item kind's icon and colour when it is a "What" column (as on the run sheet); the rest
	// are quieter. Under 38rem of width each row is a small block: the name, then each filled cell
	// under its column's name. A blank cell is a faint dash in the table and left out of the
	// block. Words as written, never markup.
	import Icon from '#lib/components/Icon.svelte';
	import { KIND_ICON } from '#lib/cue-grid.js';
	import { kindOf } from '#lib/worship.js';

	let {
		head,
		rows,
		kinds = false,
		label
	}: {
		/** Column names; empty = the table had a single row, drawn without names. */
		head: string[];
		rows: string[][];
		/** Show the item kind beside the first cell. */
		kinds?: boolean;
		label: string;
	} = $props();

	const cols = $derived(Math.max(head.length, ...rows.map((r) => r.length)));
	const name = (i: number) => head[i]?.trim() ?? '';
</script>

<div class="dtab" class:kinds style:--cols={cols}>
	<table aria-label={label}>
		{#if head.length}
			<thead>
				<tr>
					{#each head as h, i (i)}<th scope="col">{h}</th>{/each}
				</tr>
			</thead>
		{/if}
		<tbody>
			{#each rows as r, ri (ri)}
				<tr>
					{#each Array.from({ length: cols }, (_, i) => r[i]?.trim() ?? '') as cell, i (i)}
						{#if i === 0}
							<th scope="row">
								<span class="first">
									{#if kinds && cell}
										{@const k = kindOf(cell)}
										<span class="kind" style:--k="var(--k-{k})" aria-hidden="true">
											<Icon name={KIND_ICON[k]} size={14} stroke={2.4} />
										</span>
									{/if}
									<span>{cell}</span>
								</span>
							</th>
						{:else if cell}
							<td>
								{#if name(i)}<span class="lbl">{name(i)}</span>{/if}
								<span class="val">{cell}</span>
							</td>
						{:else}
							<td class="blank"><span aria-hidden="true">–</span></td>
						{/if}
					{/each}
				</tr>
			{/each}
		</tbody>
	</table>
</div>

<style>
	.dtab {
		container-type: inline-size;
		min-width: 0;
		overflow-x: auto;
		overscroll-behavior-x: contain;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: var(--t-base);
		line-height: var(--lh-body);
	}
	th,
	td {
		text-align: left;
		vertical-align: top;
		padding: var(--s-3) var(--s-4) var(--s-3) 0;
		border-bottom: 1px solid var(--ln);
		overflow-wrap: break-word;
		hyphens: manual;
	}
	thead th {
		padding-block: var(--s-2);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
		color: var(--ink3);
		border-bottom: 1px solid var(--ln2);
		white-space: nowrap;
	}
	tbody th {
		min-width: 9rem;
		font-weight: var(--w-semi);
		color: var(--ink);
	}
	td {
		min-width: 6rem;
		color: var(--ink2);
	}
	/* Who is the second column: the one people scan for, so it reads in ink. */
	td:nth-child(2) {
		color: var(--ink);
	}
	tbody tr:last-child > * {
		border-bottom: 0;
	}
	tbody tr > * {
		transition: background-color var(--dur-1) var(--press);
	}
	tbody tr:hover > * {
		background: color-mix(in srgb, var(--sf2) 60%, transparent);
	}
	.first {
		display: inline-flex;
		align-items: flex-start;
		gap: var(--s-2);
	}
	.kind {
		display: inline-grid;
		place-items: center;
		flex: none;
		width: 1.5rem;
		height: 1.5rem;
		margin-top: -1px;
		border-radius: var(--r-sm);
		color: var(--k);
		background: color-mix(in srgb, var(--k) 14%, transparent);
	}
	.lbl {
		display: none;
	}
	.blank {
		color: var(--ink3);
		opacity: 0.6;
	}
	/* Narrow: each row is a block, the name first, then each filled cell under its column's name. */
	@container (max-width: 38rem) {
		table,
		tbody,
		tr,
		th,
		td {
			display: block;
		}
		thead {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
		tr {
			padding-block: var(--s-3);
			border-bottom: 1px solid var(--ln);
		}
		tbody tr:last-child {
			border-bottom: 0;
		}
		th,
		td {
			min-width: 0;
			padding: 0;
			border: 0;
		}
		tbody tr:hover > * {
			background: none;
		}
		td {
			display: grid;
			grid-template-columns: 5.5rem minmax(0, 1fr);
			gap: var(--s-3);
			margin-top: var(--s-1);
		}
		.kinds td {
			margin-left: calc(var(--s-6) + var(--s-2));
		}
		.lbl {
			display: block;
			padding-top: 0.15em;
			font-size: var(--t-xs);
			font-weight: var(--w-bold);
			letter-spacing: var(--track-caps);
			text-transform: uppercase;
			color: var(--ink3);
		}
		.val:only-child {
			grid-column: 1 / -1;
		}
		.blank {
			display: none;
		}
	}
</style>
