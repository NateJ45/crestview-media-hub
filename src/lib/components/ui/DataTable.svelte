<script lang="ts" generics="T">
	// The one table for lists of things (people, Sundays, enquiries, files). Typed columns:
	// text, person (Avatar + name + a second line), chip (Badge), job (JobCell), date, number
	// and actions. From 720px it is a real table that fills its width, with a sticky head;
	// below, every row becomes a card of "label: value" lines, so nothing scrolls sideways.
	//
	// A whole row is one link (`href`) or one button (`onrowclick`): the first cell holds the
	// real <a> or <button>, stretched over the row, so keyboard and screen readers get a single
	// stop per row. Actions cells sit above it and keep their own controls. A column with
	// `sortable` gets a worded header button (sorted in place, `aria-sort` on the head). The
	// sort buttons are hidden on phones, where rows are cards. `empty` fills the body when
	// there are no rows. `custom` columns draw their cell with the `cell` snippet.
	import type { Snippet } from 'svelte';
	import Avatar from './Avatar.svelte';
	import Badge from './Badge.svelte';
	import Icon from '../Icon.svelte';
	import JobCell from './JobCell.svelte';
	import { listFlip } from '#lib/motion.js';
	import {
		cellText,
		nextSort,
		primaryKey,
		sortRows,
		type Column,
		type SortState
	} from './data-table.js';

	let {
		columns,
		rows,
		rowKey,
		caption,
		captionHidden = true,
		sticky = true,
		href,
		onrowclick,
		sort = $bindable(null),
		empty,
		cell,
		actions,
		rowActions
	}: {
		columns: Column<T>[];
		rows: readonly T[];
		/** A stable key per row. */
		rowKey: (row: T) => string | number;
		/** What the table lists; spoken, and shown when `captionHidden` is false. */
		caption: string;
		captionHidden?: boolean;
		/** Keep the head in view while a long table scrolls. Off for the short tables inside cards. */
		sticky?: boolean;
		/** Makes each row a link. */
		href?: (row: T) => string | null | undefined;
		/** Makes each row a button that does this (opening a DetailPanel). */
		onrowclick?: (row: T) => void;
		sort?: SortState;
		/** Shown instead of the rows when there are none. */
		empty?: Snippet;
		/** The cell of a `custom` column. */
		cell?: Snippet<[T, Column<T>]>;
		/** Content of `actions` columns. */
		actions?: Snippet<[T]>;
		/**
		 * Row-level IconButtons or a Menu icon, in a trailing cell. Shown when the row is
		 * hovered or anything in it has focus; always shown on touch screens and on phones.
		 */
		rowActions?: Snippet<[T]>;
	} = $props();

	const sorted = $derived(
		sort
			? sortRows(
					rows,
					columns.find((c) => c.key === sort!.key),
					sort.dir
				)
			: [...rows]
	);

	// The marked (else first non-actions) column carries the row's link or button.
	const primary = $derived(primaryKey(columns));
	const roled = $derived(columns.some((c) => c.role));

	function ariaSort(col: Column<T>): 'ascending' | 'descending' | 'none' | undefined {
		if (!col.sortable) return undefined;
		if (sort?.key !== col.key) return 'none';
		return sort.dir === 'asc' ? 'ascending' : 'descending';
	}
	const isEnd = (c: Column<T>) => (c.align ?? (c.type === 'number' ? 'end' : 'start')) === 'end';
</script>

{#snippet body(row: T, col: Column<T>)}
	{#if col.type === 'person'}
		<span class="who">
			<Avatar name={cellText(row, col)} size={32} />
			<span class="whotext">
				<span class="name">{cellText(row, col)}</span>
				{#if col.sub?.(row)}<span class="sub">{col.sub(row)}</span>{/if}
			</span>
		</span>
	{:else if col.type === 'chip'}
		{#if cellText(row, col)}
			<Badge tone={col.tone?.(row) ?? 'neutral'}>{cellText(row, col)}</Badge>
		{/if}
	{:else if col.type === 'job'}
		{#if col.job?.(row)}<JobCell job={col.job(row)!} name={cellText(row, col) || undefined} />{/if}
	{:else if col.type === 'custom'}
		{#if cell}{@render cell(row, col)}{/if}
	{:else if col.type === 'actions'}
		{#if actions}{@render actions(row)}{/if}
	{:else}
		{cellText(row, col)}
	{/if}
{/snippet}

<div class="dt" data-tour="data-table">
	<table class:roled class:flat={!sticky}>
		<caption class:visually-hidden={captionHidden}>{caption}</caption>
		<thead hidden={sorted.length === 0 && !!empty}>
			<tr>
				{#each columns as col (col.key)}
					<th
						scope="col"
						class:end={isEnd(col)}
						class:act={col.type === 'actions'}
						aria-sort={ariaSort(col)}
					>
						{#if col.sortable}
							<button
								type="button"
								class="sortbtn"
								onclick={() => (sort = nextSort(sort, col.key))}
							>
								<span>{col.label}</span>
								<span
									class="arrow"
									class:on={sort?.key === col.key}
									class:desc={sort?.key === col.key && sort.dir === 'desc'}
									aria-hidden="true"
								>
									<Icon name="arrow-up" size={16} stroke={2.4} />
								</span>
							</button>
						{:else if col.type === 'actions'}
							<span class="visually-hidden">{col.label}</span>
						{:else}
							{col.label}
						{/if}
					</th>
				{/each}
				{#if rowActions}
					<th scope="col" class="act ra"><span class="visually-hidden">Row actions</span></th>
				{/if}
			</tr>
		</thead>
		<tbody>
			{#each sorted as row (rowKey(row))}
				{@const link = href?.(row)}
				<tr class:clickable={!!link || !!onrowclick} animate:listFlip>
					{#each columns as col (col.key)}
						{@const isPrimary = col.key === primary}
						<td
							data-label={col.label}
							class:end={isEnd(col)}
							class:act={col.type === 'actions'}
							class:primary={isPrimary}
							class:num={col.type === 'number'}
							class:second={col.role === 'secondary'}
							class:phone-hide={col.phoneHide?.(row)}
						>
							{#if isPrimary && link}
								<a class="rowlink" href={link}>
									{@render body(row, col)}
								</a>
							{:else if isPrimary && onrowclick}
								<button type="button" class="rowlink" onclick={() => onrowclick(row)}>
									{@render body(row, col)}
								</button>
							{:else}
								{@render body(row, col)}
							{/if}
						</td>
					{/each}
					{#if rowActions}
						<td class="act ra"><div class="rowact">{@render rowActions(row)}</div></td>
					{/if}
				</tr>
			{/each}
		</tbody>
	</table>
	{#if sorted.length === 0 && empty}
		<div class="empty">{@render empty()}</div>
	{/if}
</div>

<style>
	.dt {
		min-width: 0;
		background: var(--sf);
		border-radius: var(--r-lg);
		box-shadow: var(--e-1);
	}
	table {
		width: 100%;
		border-collapse: separate;
		border-spacing: 0;
		font-size: var(--t-base);
		line-height: 1.35;
	}
	caption {
		text-align: left;
		padding: var(--s-3) var(--s-4) var(--s-2);
		font-size: var(--t-md);
		font-weight: 650;
	}
	table.flat th {
		position: static;
	}
	th {
		position: sticky;
		top: var(--sticky-top, 0px);
		z-index: 2;
		text-align: left;
		font-size: var(--t-sm);
		font-weight: 600;
		color: var(--ink2);
		background: var(--sf2);
		padding: 0 var(--s-4);
		height: 2.5rem;
		border-bottom: 1px solid var(--ln);
		white-space: nowrap;
	}
	th:first-child {
		border-top-left-radius: var(--r-lg);
	}
	th:last-child {
		border-top-right-radius: var(--r-lg);
	}
	th.end,
	td.end {
		text-align: right;
	}
	.sortbtn {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: var(--btn-h-sm);
		margin: 0 calc(-1 * var(--s-2));
		padding: 0 var(--s-2);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: inherit;
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}
	.sortbtn:hover {
		color: var(--acc);
		background: var(--accbg);
	}
	.arrow {
		display: inline-flex;
		opacity: 0.35;
		transition:
			transform var(--dur-2) var(--ease-out),
			opacity var(--dur-1) var(--press);
	}
	.arrow.on {
		opacity: 1;
		color: var(--acc);
	}
	.arrow.desc {
		transform: rotate(180deg);
	}
	td {
		height: var(--row-table);
		padding: var(--s-1) var(--s-4);
		border-bottom: 1px solid var(--ln);
		vertical-align: middle;
		color: var(--ink);
	}
	td.num {
		font-variant-numeric: tabular-nums;
	}
	tbody tr:last-child td {
		border-bottom: 0;
	}
	tbody tr:last-child td:first-child {
		border-bottom-left-radius: var(--r-lg);
	}
	tbody tr:last-child td:last-child {
		border-bottom-right-radius: var(--r-lg);
	}
	@media (hover: hover) {
		tr.clickable:hover td {
			background: var(--sf2);
		}
	}
	/* The whole row is the link: its ::after covers the row (tr is the positioned box). */
	tr {
		position: relative;
	}
	/* The link itself is a full-height target (44px), not just the text line inside the row. */
	.rowlink {
		display: flex;
		align-items: center;
		min-height: 2.75rem;
		width: 100%;
		margin: 0;
		padding: 0;
		border: 0;
		background: transparent;
		color: inherit;
		font: inherit;
		text-align: inherit;
		text-decoration: none;
		cursor: pointer;
	}
	.rowlink::after {
		content: '';
		position: absolute;
		inset: 0;
	}
	.rowlink:focus-visible {
		outline: none;
	}
	.rowlink:focus-visible::after {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
		border-radius: var(--r-sm);
	}
	td.act {
		position: relative;
		z-index: 1;
		white-space: nowrap;
	}
	.who {
		display: inline-flex;
		align-items: center;
		gap: var(--s-3);
		min-width: 0;
	}
	.whotext {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.name {
		font-weight: 650;
	}
	.sub {
		font-size: var(--t-xs);
		color: var(--ink3);
	}
	/* Row actions: out of the way until the row is hovered or something in it has focus. */
	td.ra {
		width: 1%;
		text-align: right;
	}
	.rowact {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		opacity: 0;
		transition: opacity var(--dur-1) var(--press);
	}
	tr:hover .rowact,
	tr:focus-within .rowact {
		opacity: 1;
	}
	@media (hover: none) {
		.rowact {
			opacity: 1;
		}
	}
	.empty {
		padding: var(--s-8) var(--s-5);
		border-top: 1px solid var(--ln);
	}

	/* Below 720px: each row is a card of label and value lines. No sideways scroll. */
	@media (max-width: 719px) {
		.dt {
			background: transparent;
			box-shadow: none;
		}
		table,
		tbody {
			display: block;
		}
		thead {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
		tbody {
			display: flex;
			flex-direction: column;
			gap: var(--s-3);
		}
		/* Compact cards: two-line rows where a primary (and secondary) column is marked,
		   short label and value lines otherwise. Actions sit at the right. */
		tbody {
			gap: var(--s-2);
		}
		tr {
			display: grid;
			grid-template-columns: minmax(0, 1fr) auto;
			column-gap: var(--s-2);
			padding: var(--s-1) 0;
			background: var(--sf);
			border-radius: var(--r-lg);
			box-shadow: var(--e-1);
		}
		td {
			grid-column: 1 / -1;
			display: flex;
			align-items: center;
			justify-content: space-between;
			gap: var(--s-3);
			height: auto;
			min-height: 2.25rem;
			padding: var(--s-1) var(--s-3);
			border-bottom: 0;
			text-align: right;
			background: transparent;
		}
		td.primary {
			grid-column: 1;
			grid-row: 1;
			min-height: 2.75rem;
		}
		td.second {
			grid-column: 1;
			grid-row: 2;
			min-height: 0;
			padding-top: 0;
			font-size: var(--t-sm);
			color: var(--ink2);
			justify-content: flex-start;
			text-align: left;
		}
		td.act {
			grid-column: 2;
			grid-row: 1 / span 2;
			align-self: center;
			width: auto;
		}
		.roled td:not(.primary):not(.second):not(.act):not(.num) {
			justify-content: flex-start;
			text-align: left;
		}
		.roled td:not(.num)::before {
			display: none;
		}
		.rowact {
			opacity: 1;
		}
		tbody tr:last-child td:first-child,
		tbody tr:last-child td:last-child {
			border-radius: 0;
		}
		td::before {
			content: attr(data-label);
			flex-shrink: 0;
			font-size: var(--t-xs);
			font-weight: 600;
			color: var(--ink3);
			text-align: left;
		}
		td.primary {
			display: block;
			padding-block: var(--s-2);
			text-align: left;
		}
		td.primary::before,
		td.act::before {
			display: none;
		}
		td.phone-hide {
			display: none;
		}
		td.act {
			justify-content: flex-end;
			flex-wrap: wrap;
			padding-block: 0;
		}
		.empty {
			border-radius: var(--r-lg);
			background: var(--sf);
			box-shadow: var(--e-1);
			border-top: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.arrow {
			transition: none;
		}
	}
</style>
