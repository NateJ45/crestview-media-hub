<script lang="ts" generics="T">
	// The one table for lists of things (people, Sundays, enquiries, files). Typed columns:
	// text, person (Avatar + name + a second line), chip (Badge), job (JobCell), date, number
	// and actions. docs/DESIGN.md "Lists and tables".
	//
	// From 720px it is a real table that fills its width, with a sticky head. When its columns
	// need more room than the panel has, it scrolls sideways inside its own box: the first
	// column stays put (a hairline once it has moved), the right edge fades and a worded
	// "More columns" button in the head scrolls on. The box is a labelled region that takes
	// focus, so arrow keys scroll it too. Blank cells show a faint dash.
	//
	// Below 720px each row is a compact phone row in the ListRow shape: the `primary` cell as
	// the title (with the link and a chevron), one `status` chip beside it, a muted line of
	// `secondary` and `meta` cells joined by dots, then any `detail` lines. Blank cells are
	// dropped, so a card is never "Preferences: None". `phoneFacts` (default 2) caps the muted
	// line: it takes `secondary` then `meta` cells until it holds that many.
	//
	// `selectable` (`bind:selected`, row keys): from 720px a checkbox column (Shift-click ticks
	// a range, Space on a focused row ticks it, Esc clears); on a phone a worded "Select" button
	// in the toolbar area turns on a 44px checkbox in each row and row taps toggle. Pair it with
	// `BulkBar`. A column's `withheld(row)` prints "Not shared with you" in its place.
	// docs/DESIGN.md "Bulk selection".
	//
	// A whole row is one link (`href`) or one button (`onrowclick`): the primary cell holds the
	// real <a> or <button>, stretched over the row, so keyboard and screen readers get a single
	// stop per row. Actions cells sit above it and keep their own controls. A column with
	// `sortable` gets a worded header button (`aria-sort` on the head). `empty` fills the body
	// when there are no rows; `toolbar` is the one row of controls at the top of the table's
	// card (search, a Segmented, filters).
	import { onMount, type Snippet } from 'svelte';
	import Avatar from './Avatar.svelte';
	import Badge from './Badge.svelte';
	import StatusChip from './StatusChip.svelte';
	import StatusKey from './StatusKey.svelte';
	import Button from './Button.svelte';
	import Withheld from './Withheld.svelte';
	import Icon from '../Icon.svelte';
	import JobCell from './JobCell.svelte';
	import MoreColumns from './MoreColumns.svelte';
	import { goto } from '$app/navigation';
	import { contextMenu, linkMenu } from './context-menu.svelte.js';
	import type { CtxSpec } from '#lib/context-menu.js';
	import { listFlip } from '#lib/motion.js';
	import { edgeFade } from '#lib/edge-fade.js';
	import {
		cellText,
		isBlank,
		nextSort,
		phoneOverflow,
		phoneRole,
		primaryKey,
		sortRows,
		type Column,
		type SortState
	} from './data-table.js';

	// A status tone with no `state` key still draws a glyph, so no state chip is bare (M24).
	const STATUS_GLYPH = { ok: 'check', warn: 'alert', info: 'info' } as const;

	let {
		columns,
		rows,
		rowKey,
		caption,
		captionHidden = true,
		sticky = true,
		href,
		onrowclick,
		rowmenu,
		sort = $bindable(null),
		empty,
		cell,
		actions,
		rowActions,
		toolbar,
		phoneFacts = 2,
		selectable = false,
		selected = $bindable([])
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
		/**
		 * The row's context menu (DESIGN.md "Context menus"): groups of actions the row already
		 * offers (its buttons, its "more" list), or nothing for a row with none. The table puts a
		 * linked row's own link first (open, new tab, copy link); a row that is a button
		 * (`onrowclick`) names that press itself, in the page's own word ("Details", "Edit").
		 */
		rowmenu?: (row: T) => CtxSpec['groups'] | null | undefined | false;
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
		/** One row of controls (a `Toolbar`) at the top of the table's card. */
		toolbar?: Snippet;
		/** How many facts the phone row's muted line holds (`secondary` first, then `meta`). */
		phoneFacts?: number;
		/** Rows can be ticked: a checkbox column from 720px, a "Select" button on a phone. */
		selectable?: boolean;
		/** The keys (`rowKey`) of the ticked rows. */
		selected?: (string | number)[];
	} = $props();

	function rowSpec(row: T): CtxSpec | null {
		const more = rowmenu?.(row) || [];
		const name = rowName(row);
		const link = href?.(row);
		// A linked row always has its link menu, anywhere on the row; a row with neither a link
		// nor actions of its own has nothing to offer and keeps the browser's.
		if (link) return linkMenu(name, link, ...more);
		return more.length ? { label: name, groups: more } : null;
	}

	const sorted = $derived(
		sort
			? sortRows(
					rows,
					columns.find((c) => c.key === sort!.key),
					sort.dir
				)
			: [...rows]
	);

	// Status chips on a phone (Nathan, 2026-12-11; DESIGN.md "Icon-only status on phones"): when a
	// table's chips come from a few words (at most six), each chip shows its glyph alone under
	// 480px and the table draws the key once above its rows. Varied words ("2 of 5 steps") keep them.
	const chipKey = $derived.by(() => {
		const seen = new Map<
			string,
			{ state?: string; label: string; tone?: 'ok' | 'warn' | 'info'; icon?: string }
		>();
		for (const col of columns) {
			if (col.type !== 'chip') continue;
			for (const r of sorted) {
				const t = cellText(r, col);
				if (!t) continue;
				const k = col.state?.(r);
				const tone = col.tone?.(r) ?? 'neutral';
				if (k) seen.set(`${k}|${t}`, { state: k, label: t });
				else if (tone === 'ok' || tone === 'warn' || tone === 'info')
					seen.set(`${tone}|${t}`, { label: t, tone, icon: STATUS_GLYPH[tone] });
				else return [];
			}
		}
		return seen.size <= 6 ? [...seen.values()] : [];
	});
	const shortChips = $derived(chipKey.length > 0);

	// The marked (else first non-actions) column carries the row's link or button.
	const primary = $derived(primaryKey(columns));
	const roled = $derived(columns.some((c) => c.role));
	const roles = $derived(columns.map((c) => phoneRole(c, roled)));
	const avatarLead = $derived(columns.find((c) => c.key === primary)?.type === 'person');

	// Selecting. `phone` is under 720px; `selecting` is the phone's Select mode (desktop always
	// shows the boxes). Leaving it follows the selection going empty (BulkBar's "Done").
	let phone = $state(false);
	let selecting = $state(false);
	const sel = $derived(new Set(selected));
	const allKeys = $derived(sorted.map((r) => rowKey(r)));
	const nSel = $derived(allKeys.filter((k) => sel.has(k)).length);
	const primaryCol = $derived(columns.find((c) => c.key === primary));
	let anchor: string | number | null = null;
	let hadSel = false;
	$effect(() => {
		const n = selected.length;
		if (hadSel && n === 0) selecting = false;
		hadSel = n > 0;
	});
	const rowName = (row: T) => (primaryCol && cellText(row, primaryCol).trim()) || 'this row';
	function tick(key: string | number, shift: boolean) {
		const on = !sel.has(key);
		let keys: (string | number)[] = [key];
		if (shift && anchor !== null && allKeys.includes(anchor)) {
			const a = allKeys.indexOf(anchor);
			const b = allKeys.indexOf(key);
			keys = allKeys.slice(Math.min(a, b), Math.max(a, b) + 1);
		}
		const next = new Set(selected);
		for (const k of keys) {
			if (on) next.add(k);
			else next.delete(k);
		}
		selected = [...next];
		anchor = key;
	}
	function tickAll() {
		const next = new Set(selected);
		const all = nSel === allKeys.length && allKeys.length > 0;
		for (const k of allKeys) {
			if (all) next.delete(k);
			else next.add(k);
		}
		selected = [...next];
	}
	const picking = () => selectable && phone && selecting;
	const OWN = 'td.act, .rowact, .selhit';
	function rowClick(e: MouseEvent, row: T, link: string | null | undefined) {
		if (picking() && !(e.target as HTMLElement).closest(OWN)) {
			e.preventDefault();
			tick(rowKey(row), false);
			return;
		}
		if (link || onrowclick) rowPress(e, row, link);
	}
	function rowKeydown(e: KeyboardEvent, row: T) {
		if (!selectable || e.key !== ' ' || (phone && !selecting)) return;
		const t = e.target as HTMLElement;
		if (!(t.tagName === 'TR' || t.classList.contains('rowlink'))) return;
		e.preventDefault();
		tick(rowKey(row), e.shiftKey);
	}
	function rowKeyup(e: KeyboardEvent) {
		// A button row would otherwise open on the key's release.
		if (selectable && e.key === ' ' && (e.target as HTMLElement).classList.contains('rowlink'))
			e.preventDefault();
	}
	function boxKeydown(e: KeyboardEvent) {
		if (e.key === 'Escape' && nSel > 0) selected = [];
	}

	function ariaSort(col: Column<T>): 'ascending' | 'descending' | 'none' | undefined {
		if (!col.sortable) return undefined;
		if (sort?.key !== col.key) return 'none';
		return sort.dir === 'asc' ? 'ascending' : 'descending';
	}
	const isEnd = (c: Column<T>) => (c.align ?? (c.type === 'number' ? 'end' : 'start')) === 'end';

	// Wide tables: scroll sideways inside the box only when the columns do not fit.
	let box = $state<HTMLElement>();
	let over = $state(false);
	let moved = $state(false);
	let headTop = $state(0);
	function measure() {
		if (!box) return;
		const wide = matchMedia('(min-width: 720px)').matches;
		const room = box.scrollWidth - box.clientWidth;
		over = wide && room > 2;
		moved = over && box.scrollLeft > 2;
		headTop = box.querySelector('thead')?.offsetTop ?? 0;
	}
	// In the scrolling box the first column is sticky, which keeps the row link's overlay to
	// that cell; a press anywhere else on the row (not on a control) follows the same link.
	// It runs at any width, not only when scrolling: a press that goes down on the overlay and
	// comes up on a cell's content is a click on the row itself, and must still open it.
	// Mouse and touch only: the link in the first cell stays the one keyboard stop.
	function rowPress(e: MouseEvent, row: T, link: string | null | undefined) {
		const t = e.target as HTMLElement;
		if (t.closest('a, button, input, select, textarea, label, summary')) return;
		// Click the row's own link (not goto), so the page change knows which row opened it and
		// the row can grow into the next page (DESIGN.md "Card opens into its page").
		const a = (e.currentTarget as HTMLElement).querySelector<HTMLAnchorElement>('a.rowlink');
		if (a) a.click();
		else if (link) goto(link);
		else onrowclick?.(row);
	}

	onMount(() => {
		const mq = matchMedia('(max-width: 719.98px)');
		const syncPhone = () => {
			phone = mq.matches;
			if (!phone) selecting = false;
		};
		syncPhone();
		mq.addEventListener('change', syncPhone);
		measure();
		const ro = new ResizeObserver(measure);
		if (box) {
			ro.observe(box);
			const t = box.querySelector('table');
			if (t) ro.observe(t);
		}
		return () => {
			ro.disconnect();
			mq.removeEventListener('change', syncPhone);
		};
	});
</script>

{#snippet body(row: T, col: Column<T>)}
	{#if col.withheld?.(row)}
		<Withheld dd={false} />
	{:else if col.type === 'person'}
		<span class="who">
			<Avatar name={cellText(row, col)} size={32} />
			<span class="whotext">
				<span class="name">{cellText(row, col)}</span>
				{#if col.sub?.(row)}<span class="sub">{col.sub(row)}</span>{/if}
			</span>
		</span>
	{:else if col.type === 'chip'}
		{#if cellText(row, col)}
			{@const key = col.state?.(row)}
			{@const tone = col.tone?.(row) ?? 'neutral'}
			{#if key}
				<StatusChip state={key} label={cellText(row, col)} short={shortChips} />
			{:else if tone === 'ok' || tone === 'warn' || tone === 'info'}
				<StatusChip
					label={cellText(row, col)}
					{tone}
					icon={STATUS_GLYPH[tone]}
					short={shortChips}
				/>
			{:else}
				<Badge {tone}>{cellText(row, col)}</Badge>
			{/if}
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

<!-- Esc clears the ticks: a pointer-free shortcut, the checkboxes stay the real controls. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	class="dt"
	class:over
	class:moved
	class:selectable
	class:has-tools={!!toolbar}
	data-tour="data-table"
	style:--first-min={columns[0]?.minWidth}
	onkeydown={selectable ? boxKeydown : undefined}
>
	{#if toolbar || selectable}
		<div class="tools" class:solo={!toolbar}>
			{#if toolbar}{@render toolbar()}{/if}
			{#if selectable}
				<div class="selrow">
					<Button variant="secondary" size="sm" onclick={() => (selecting = !selecting)}>
						{selecting ? 'Done' : 'Select'}
					</Button>
				</div>
			{/if}
		</div>
	{/if}
	{#if shortChips && sorted.length > 1}<StatusKey items={chipKey} />{/if}
	<div class="frame">
		<!-- A labelled region that takes focus only matters while it scrolls; it is harmless when it does not. -->
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div
			class="box"
			bind:this={box}
			onscroll={measure}
			use:edgeFade={{ left: false }}
			role={over ? 'region' : undefined}
			aria-label={over ? `${caption}, scrolls sideways` : undefined}
			tabindex={over ? 0 : undefined}
		>
			<table
				class:roled
				class:flat={!sticky}
				class:avlead={avatarLead}
				class:selecting
				data-vt-cards={href ? '' : undefined}
			>
				<caption class:visually-hidden={captionHidden}>{caption}</caption>
				<thead hidden={sorted.length === 0 && !!empty}>
					<tr>
						{#if selectable}
							<th scope="col" class="sel">
								<span class="selhit">
									<input
										type="checkbox"
										class="selbox"
										aria-label="Select all"
										checked={nSel > 0 && nSel === allKeys.length}
										indeterminate={nSel > 0 && nSel < allKeys.length}
										onchange={tickAll}
									/>
								</span>
							</th>
						{/if}
						{#each columns as col (col.key)}
							<th
								scope="col"
								class:end={isEnd(col)}
								class:act={col.type === 'actions'}
								class:wide-only={col.wideOnly}
								class:phone-only={col.phoneOnly}
								aria-sort={ariaSort(col)}
								style:min-width={col.minWidth}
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
						{@const over = phoneOverflow(row, columns, roles, primary, phoneFacts)}
						{@const key = rowKey(row)}
						<!-- The row press is a pointer shortcut; the first cell's link or button is the real control. -->
						<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
						<tr
							class:clickable={!!link || !!onrowclick}
							class:linked={!!link}
							class:picked={selectable && sel.has(key)}
							onclick={link || onrowclick || selectable ? (e) => rowClick(e, row, link) : undefined}
							onkeydown={selectable ? (e) => rowKeydown(e, row) : undefined}
							onkeyup={selectable ? rowKeyup : undefined}
							animate:listFlip
							use:contextMenu={{ items: () => rowSpec(row), links: link ?? false }}
						>
							{#if selectable}
								<td class="sel">
									<!-- The span widens the target; a press on it ticks (Shift keeps its range). -->
									<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
									<span
										class="selhit"
										onclick={(e) => {
											if (e.target === e.currentTarget) tick(key, e.shiftKey);
										}}
									>
										<input
											type="checkbox"
											class="selbox"
											aria-label="Select {rowName(row)}"
											checked={sel.has(key)}
											onclick={(e) => tick(key, e.shiftKey)}
										/>
									</span>
								</td>
							{/if}
							{#each columns as col, ci (col.key)}
								{@const isPrimary = col.key === primary}
								{@const blank = !isPrimary && isBlank(row, col)}
								<td
									data-label={col.label}
									class:end={isEnd(col)}
									class:act={col.type === 'actions'}
									class:primary={isPrimary}
									class:num={col.type === 'number'}
									class:blank
									class:second={!isPrimary && roles[ci] === 'secondary'}
									class:status={!isPrimary && roles[ci] === 'status'}
									class:meta={!isPrimary && roles[ci] === 'meta' && col.type !== 'actions'}
									class:detail={!isPrimary && roles[ci] === 'detail'}
									class:tile={!isPrimary && roles[ci] === 'tile'}
									class:wide-only={col.wideOnly}
									class:phone-only={col.phoneOnly}
									class:phone-hide={roles[ci] === 'hide' ||
										!!col.phoneHide?.(row) ||
										over.has(col.key)}
								>
									{#if isPrimary && link}
										<a class="rowlink" href={link}>
											{@render body(row, col)}
										</a>
									{:else if isPrimary && onrowclick}
										<button
											type="button"
											class="rowlink"
											onclick={() => {
												if (!picking()) onrowclick(row);
											}}
										>
											{@render body(row, col)}
										</button>
									{:else if !blank}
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
		</div>
		<MoreColumns box={over ? box : undefined} top={headTop} flush={!!toolbar} />
	</div>
	{#if sorted.length === 0 && empty}
		<div class="empty">{@render empty()}</div>
	{/if}
</div>

<style>
	.dt {
		--sel-w: calc(var(--btn-h) + var(--s-2));
		min-width: 0;
		background: var(--sf);
		border-radius: var(--r-lg);
		box-shadow: var(--e-1);
	}
	.tools {
		padding: var(--s-3) var(--s-4);
		border-bottom: 1px solid var(--ln);
	}
	.frame {
		position: relative;
		min-width: 0;
	}
	.box {
		min-width: 0;
		border-radius: inherit;
	}
	.box:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	table {
		width: 100%;
		border-collapse: separate;
		border-spacing: 0;
		font-size: var(--t-base);
		line-height: var(--lh-snug);
	}
	caption {
		text-align: left;
		padding: var(--s-3) var(--s-4) var(--s-2);
		font-size: var(--t-md);
		font-weight: var(--w-bold);
	}
	/* Inside a Card the head stays put: the card clips its overflow, so it, not the page, would
	   be the sticky head's box, and --sticky-top would push the head down over the first rows. */
	table.flat th,
	:global(.card) table th {
		position: static;
	}
	th {
		position: sticky;
		top: var(--sticky-top, 0px);
		z-index: 2;
		text-align: left;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ink2);
		background: var(--sf2);
		padding: 0 var(--s-4);
		height: 2.5rem;
		border-bottom: 1px solid var(--ln);
		white-space: nowrap;
	}
	.dt:not(.has-tools) th:first-child {
		border-top-left-radius: var(--r-lg);
	}
	.dt:not(.has-tools) th:last-child {
		border-top-right-radius: var(--r-lg);
	}
	th.end,
	td.end {
		text-align: right;
	}
	.sortbtn {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1h);
		min-height: var(--btn-h-sm);
		margin: 0 calc(-1 * var(--s-2));
		padding: 0 var(--s-2);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: inherit;
		font: inherit;
		font-weight: var(--w-semi);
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
		font-family: var(--font-num);
		font-variant-numeric: tabular-nums;
	}
	/* A blank cell in the table: a faint dash, not read aloud. */
	td.blank::after {
		content: '–';
		content: '–' / '';
		color: var(--ink3);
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
	/* No press shrink here (app.css scales every pressed button): a transform makes the button
	   the box its ::after fills, so the row-wide overlay would collapse to the first cell
	   mid-press and the release would miss it. */
	button.rowlink:active {
		transform: none;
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
	/* A control of its own inside a cell stays pressable above the row's link: the same list
	   `rowPress` leaves alone, so a dropdown or field in a row never opens the row instead. */
	td:not(.primary) :global(:is(a, button, input, select, textarea, label, summary)) {
		position: relative;
		z-index: 1;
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
		font-weight: var(--w-semi);
	}
	.sub {
		font-size: var(--t-xs);
		font-weight: var(--w-regular);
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
		gap: var(--s-h);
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
	/* Selecting: the checkbox column (desktop) and the phone's leading box. */
	th.sel,
	td.sel {
		width: var(--sel-w);
		min-width: var(--sel-w);
		padding: 0 var(--s-2);
		text-align: center;
	}
	.selhit {
		position: relative;
		z-index: 1;
		display: grid;
		place-items: center;
		min-width: var(--btn-h);
		min-height: var(--btn-h);
		cursor: pointer;
	}
	.selbox {
		inline-size: var(--s-5);
		block-size: var(--s-5);
		margin: 0;
		accent-color: var(--acc);
		cursor: pointer;
	}
	.selbox:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	tr.picked td {
		background: var(--accbg);
	}
	/* A phone row is one block: tint the row, not each fact. */
	@media (max-width: 719.98px) {
		tr.picked {
			background: var(--accbg);
		}
		tr.picked td {
			background: transparent;
		}
	}
	.selrow {
		display: flex;
		justify-content: flex-end;
		padding-top: var(--s-2);
	}
	.tools.solo .selrow {
		padding-top: 0;
	}
	.empty {
		padding: var(--s-8) var(--s-5);
		border-top: 1px solid var(--ln);
	}

	/* From 720px, a table wider than its panel scrolls in its own box (measured: `over`). */
	@media (min-width: 720px) {
		.selrow,
		.tools.solo {
			display: none;
		}
		/* With a checkbox column the first two columns stay put: the box, then the name. */
		.over.selectable th.sel:first-child,
		.over.selectable td.sel:first-child {
			width: var(--sel-w);
			min-width: var(--sel-w);
		}
		.over.selectable th.sel + th,
		.over.selectable td.sel + td {
			position: sticky;
			left: var(--sel-w);
			z-index: 1;
			background: var(--sf);
			white-space: nowrap;
			min-width: var(--first-min, 9rem);
		}
		.over.selectable th.sel + th {
			z-index: 3;
			background: var(--sf2);
		}
		.over.selectable tr.picked td.sel,
		.over.selectable tr.picked td.sel + td {
			background: var(--accbg);
		}
		.over.moved.selectable th.sel:first-child,
		.over.moved.selectable td.sel:first-child {
			box-shadow: none;
		}
		.over.moved.selectable th.sel + th,
		.over.moved.selectable td.sel + td {
			box-shadow: inset -1px 0 0 var(--ln2);
		}
		@media (hover: hover) {
			.over.selectable tr.clickable:not(.picked):hover td.sel + td {
				background: var(--sf2);
			}
		}
		.over .box {
			overflow-x: auto;
			overflow-y: auto;
			max-height: calc(100dvh - var(--sticky-top, 0px) - 2rem);
			overscroll-behavior-x: contain;
		}
		/* Inside the box the head sticks to the box, not the page. */
		.over th,
		:global(.card) .over th {
			position: sticky;
			top: 0;
		}
		/* The first column stays put; a hairline once the rest has moved under it. */
		.over th:first-child,
		.over td:first-child {
			position: sticky;
			left: 0;
			z-index: 1;
			background: var(--sf);
			white-space: nowrap;
			min-width: var(--first-min, 9rem);
		}
		.over th:first-child {
			z-index: 3;
			background: var(--sf2);
		}
		.over.moved th:first-child,
		.over.moved td:first-child {
			box-shadow: inset -1px 0 0 var(--ln2);
		}
		@media (hover: hover) {
			.over tr.clickable {
				cursor: pointer;
			}
			.over tr.clickable:hover td:first-child {
				background: var(--sf2);
			}
		}
	}

	/* A `phoneOnly` column is the phone row's alone. */
	@media (min-width: 720px) {
		.phone-only {
			display: none;
		}
	}

	/* A `wideOnly` column is the table's from 1280px (the phone row follows `role`). */
	@media (min-width: 720px) and (max-width: 1279.98px) {
		.wide-only {
			display: none;
		}
	}

	/* Below 720px: each row is a compact phone row (the ListRow shape). No sideways scroll. */
	@media (max-width: 719.98px) {
		.dt {
			background: transparent;
			box-shadow: none;
		}
		.tools {
			padding: 0 0 var(--s-3);
			border-bottom: 0;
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
		/* One card holding the rows, hairlines between them. */
		tbody {
			border-radius: var(--r-lg);
			background: var(--sf);
			box-shadow: var(--e-1);
			overflow: clip;
		}
		tr {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			column-gap: var(--s-2);
			min-height: var(--row-list);
			padding: var(--s-2) var(--s-3) var(--s-2) var(--s-4);
			border-bottom: 1px solid var(--ln);
		}
		tbody tr:last-child {
			border-bottom: 0;
		}
		tbody:empty {
			display: none;
		}
		/* Inside a Card the card is already the surface: no second shadow. */
		:global(.card) .dt tbody {
			border-radius: 0;
			box-shadow: none;
			background: transparent;
		}
		/* A line break between the title line and the rest. */
		tr::before {
			content: '';
			order: 3;
			flex-basis: 100%;
			height: 0;
		}
		/* A linked row ends its title line with a chevron. */
		tr.linked::after {
			content: '';
			order: 2;
			flex: none;
			width: 8px;
			height: 8px;
			margin: 0 var(--s-1) 0 var(--s-1);
			border-top: 2px solid var(--ink3);
			border-right: 2px solid var(--ink3);
			transform: rotate(45deg);
		}
		/* A row with its own action button already says it opens: no chevron beside it. At Large
		   text the chevron had nowhere to sit and wrapped onto a line of its own (Roster). */
		tr.linked:has(td.act:not(.blank, .phone-hide))::after {
			display: none;
		}
		td {
			display: block;
			height: auto;
			min-height: 0;
			padding: 0;
			border-bottom: 0;
			text-align: left;
			background: transparent;
		}
		/* Wins over every layout rule below: a blank or phone-hidden cell is never in the row. */
		td.blank,
		td.phone-hide {
			display: none !important;
		}
		td.primary {
			order: 0;
			/* A real basis: when a chip and actions beside the title would leave it less than this,
			   they wrap under it (a zero basis left it one word a line beside them). */
			flex: 1 1 10rem;
			min-width: 0;
			font-weight: var(--w-semi);
			overflow-wrap: break-word;
		}
		td.status {
			order: 1;
			flex: none;
		}
		td.act {
			order: 1;
			flex: none;
			display: flex;
			flex-wrap: wrap;
			justify-content: flex-end;
			gap: var(--s-1);
		}
		/* A row with its own button keeps the title line for the name and that button: the state
		   chip leads the muted line instead, so the button never wraps into the middle of the
		   card (Roster at 320px: name, chip and Edit were three things on one line). */
		tr:has(td.act:not(.blank, .phone-hide)) td.status {
			order: 4;
			margin-right: var(--s-1);
		}
		/* The muted line: secondary, then the meta cells joined by dots. */
		td.second,
		td.meta {
			order: 4;
			flex: none;
			max-width: 100%;
			font-size: var(--t-sm);
			line-height: var(--lh-body);
			color: var(--ink2);
		}
		/* A dot AFTER each muted fact that another follows (secondary facts too), so a line that
		   wraps never starts with one. */
		:is(td.second, td.meta):not(.blank, .phone-hide, .act):has(
				~ :is(td.second, td.meta):not(.blank, .phone-hide, .act)
			)::after,
		tr:has(td.act:not(.blank, .phone-hide))
			td.status:not(.blank, .phone-hide):has(~ td.meta:not(.blank, .phone-hide, .act))::after {
			content: '·';
			content: '·' / '';
			margin-left: var(--s-2);
			color: var(--ink3);
		}
		td.meta.num::before {
			content: attr(data-label) ' ';
		}
		/* A person row: every line starts under the name, the avatar hangs to its left. */
		.avlead tr {
			padding-left: calc(var(--s-4) + var(--s-8) + var(--s-3));
		}
		.avlead td.primary {
			margin-left: calc(calc(var(--s-8) * -1) - var(--s-3));
		}
		/* A few labelled lines, short, under the muted line. */
		td.detail {
			order: 5;
			flex-basis: 100%;
			display: flex;
			gap: var(--s-2);
			padding-top: var(--s-h);
			font-size: var(--t-sm);
		}
		td.detail::before {
			content: attr(data-label);
			flex-shrink: 0;
			color: var(--ink3);
		}
		/* Tiles: label over value, two to a line. */
		td.tile {
			order: 6;
			flex: 0 0 calc(50% - var(--s-2) / 2);
			display: flex;
			flex-direction: column;
			align-items: flex-start;
			gap: var(--s-h);
			padding-top: var(--s-2);
		}
		td.tile::before {
			content: attr(data-label);
			font-size: var(--t-xs);
			color: var(--ink3);
		}
		/* No roles at all: the card is label and value lines. */
		table:not(.roled) td:not(.primary):not(.act) {
			order: 5;
			flex-basis: 100%;
			display: flex;
			justify-content: space-between;
			gap: var(--s-3);
			min-height: 2rem;
			align-items: center;
			font-size: var(--t-sm);
			text-align: right;
		}
		table:not(.roled) td:not(.primary):not(.act)::before {
			content: attr(data-label);
			flex-shrink: 0;
			color: var(--ink3);
			text-align: left;
		}
		td.primary .rowlink {
			min-height: var(--tap);
		}
		.rowact {
			opacity: 1;
		}
		tbody tr:last-child td:first-child,
		tbody tr:last-child td:last-child {
			border-radius: 0;
		}
		/* The select column: off until Select is pressed, then a 44px box hung in the leading slot. */
		table:not(.selecting) td.sel:not(.primary):not(.act) {
			display: none;
		}
		table.selecting td.sel:not(.primary):not(.act) {
			display: grid;
			position: absolute;
			top: 50%;
			left: var(--s-1);
			width: var(--tap);
			min-width: 0;
			height: var(--tap);
			padding: 0;
			transform: translateY(-50%);
			z-index: 2;
		}
		td.sel::before {
			content: none !important; /* raw-ok: beats the label-and-value card's ::before */
		}
		table.selecting tr {
			padding-left: calc(var(--tap) + var(--s-2));
		}
		table.selecting.avlead tr {
			padding-left: calc(var(--tap) + var(--s-2) + var(--s-8) + var(--s-3));
		}
		.selhit {
			min-width: var(--tap);
			min-height: var(--tap);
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
