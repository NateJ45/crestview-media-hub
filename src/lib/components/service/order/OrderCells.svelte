<script lang="ts">
	// One line of an order of service: start, length, item with its key, who leads and a note per
	// team (DESIGN.md "The order list"). The same cells for a volunteer reading and a leader changing
	// it. With room the notes are a column of their own; narrower they sit under the item, and on a
	// phone the length sits under the start. The parent is the container (`order-list`) and passes
	// the columns, the same for every line.
	import Icon from '#lib/components/Icon.svelte';
	import { kindLabel } from '#lib/content/order.js';
	import { JOB_ICON, JOB_NAMES, KIND_ICON } from '#lib/cue-grid.js';
	import type { OrderCols, OrderLine } from '#lib/order-rows.js';
	import type { JobTone } from '#lib/team.js';

	let {
		line,
		cols,
		mine = [],
		music = 0,
		late = false
	}: {
		/** Absent: the column names. */
		line?: OrderLine;
		cols: OrderCols;
		/** The reader's own jobs: their cue shows under the item. */
		mine?: JobTone[];
		/** Charts, lyrics and recordings on it that this person may open. */
		music?: number;
		/** Changed after the late hour (order-late.ts). */
		late?: boolean;
	} = $props();

	const cues = $derived(mine.filter((j) => line?.cues[j]));
</script>

{#if line}
	<span class="cells">
		{#if cols.start}<span class="start">{line.start}</span>{/if}
		{#if cols.length}<span class="len">{line.length}</span>{/if}
		<span class="title">
			<span class="kind" style:--k="var(--k-{line.kind})">
				<Icon name={KIND_ICON[line.kind]} size={16} stroke={2.2} />
				<span class="visually-hidden">{kindLabel(line.kind)}: </span>
			</span>
			<span class="name" class:empty={!line.title}>{line.title || 'Untitled item'}</span>
			{#if line.key}<span class="key" title="Key">{line.key}</span>{/if}
			{#if music}<span class="music">{music === 1 ? '1 file' : `${music} files`}</span>{/if}
			{#if late}<span class="late">Changed late</span>{/if}
			{#if line.detail}<span class="detail">{line.detail}</span>{/if}
		</span>
		{#if cols.who}<span class="who">{line.who}</span>{/if}
		{#if line.notes.length}
			<span class="notes">
				{#each line.notes as n (n.team)}
					<span><b>{n.team}:</b> {n.text}</span>
				{/each}
			</span>
		{/if}
		{#if cues.length}
			<span class="cue">
				{#each cues as j (j)}
					<span style:--jc="var(--{j})">
						<Icon name={JOB_ICON[j]} size={16} stroke={2.2} />
						<span><b>{JOB_NAMES[j]}:</b> {line.cues[j]}</span>
					</span>
				{/each}
			</span>
		{/if}
	</span>
{:else}
	<span class="cells head">
		{#if cols.start}<span class="start">Start</span>{/if}
		{#if cols.length}<span class="len">Length</span>{/if}
		<span class="title">Item</span>
		{#if cols.who}<span class="who">Leads</span>{/if}
		{#if cols.notes}<span class="notes">Notes</span>{/if}
	</span>
{/if}

<style>
	.cells {
		display: grid;
		grid-template-columns: var(--cm);
		grid-template-areas: var(--am);
		align-items: baseline;
		column-gap: var(--s-3);
		min-width: 0;
		width: 100%;
	}
	.start {
		grid-area: start;
	}
	.len {
		grid-area: len;
	}
	.title {
		grid-area: title;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 var(--s-2);
		min-width: 0;
		position: relative;
		padding-inline-start: var(--s-6);
	}
	.head .title {
		padding: 0;
	}
	.who {
		grid-area: who;
	}
	.notes {
		grid-area: notes;
		display: grid;
	}
	.cue {
		grid-area: cue;
		display: grid;
	}
	.start,
	.len,
	.who,
	.notes,
	.cue,
	.detail {
		min-width: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		overflow-wrap: anywhere;
	}
	.start,
	.len {
		font-variant-numeric: tabular-nums;
	}
	.kind {
		position: absolute;
		inset-block-start: 0;
		inset-inline-start: 0;
		display: grid;
		place-items: center;
		height: 1lh;
		color: var(--k);
	}
	.name {
		min-width: 0;
		max-width: 100%;
		overflow-wrap: anywhere;
	}
	.name.empty {
		color: var(--ink3);
	}
	.key {
		padding: 0 var(--s-2);
		border-radius: var(--r-pill);
		box-shadow: var(--ring);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		white-space: nowrap;
	}
	.music {
		color: var(--acc);
		font-size: var(--t-sm);
		white-space: nowrap;
	}
	.late {
		padding: 0 var(--s-2);
		border-radius: var(--r-pill);
		background: var(--warnbg);
		color: var(--ink);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		white-space: nowrap;
	}
	.cue > span {
		display: flex;
		align-items: baseline;
		gap: var(--s-1);
		min-width: 0;
	}
	.cue > span > :global(svg) {
		flex: none;
		align-self: center;
		color: var(--jc);
	}
	.head > * {
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
	.head .notes {
		display: none;
	}
	@container order-list (min-width: 720px) {
		.cells {
			grid-template-columns: var(--cw);
			grid-template-areas: var(--aw);
		}
		.head .notes {
			display: block;
		}
	}
	@container order-list (max-width: 479.98px) {
		.cells {
			grid-template-columns: var(--cn);
			grid-template-areas: var(--an);
		}
	}
</style>
