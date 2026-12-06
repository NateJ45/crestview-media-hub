<script lang="ts" generics="T extends ListItem">
	// A list of typed items you add to, edit in place, put in order and archive (training
	// links, the order of service). One panel of rows; one row is open at a time, and each row
	// has Move up, Move down and Archive as buttons (no dragging needed, WCAG 2.5.7). A long
	// list gets a find field. Archive never deletes: the item moves to a closed "Archived" list
	// with Restore. A polite live region says where a moved item landed, and focus stays on the
	// item you moved. With `name`, a hidden input carries the whole list as JSON for a plain
	// form action. Problems from the server show beside the field.
	// Logic and its tests: list-editor.ts. docs/DESIGN.md "List editor".
	import { tick } from 'svelte';
	import Icon from '../Icon.svelte';
	import Button from '../ui/Button.svelte';
	import EmptyState from '../ui/EmptyState.svelte';
	import Field from '../ui/Field.svelte';
	import IconButton from '../ui/IconButton.svelte';
	import { listFlip, rise } from '#lib/motion.js';
	import {
		addItem,
		archiveItem,
		canMove,
		mergeProblems,
		moveItem,
		moveWords,
		restoreItem,
		setField,
		validateItems,
		type ListField,
		type ListItem,
		type ListProblems
	} from './list-editor.js';

	let {
		items = $bindable(),
		fields,
		itemLabel,
		itemMeta,
		newItem,
		problems,
		name,
		addLabel = 'Add an item',
		uid = 'le',
		fixed = false
	}: {
		items: T[];
		fields: ListField[];
		/** A row's title when it is closed. */
		itemLabel: (item: T) => string;
		/** A quiet line after the title on a closed row (where a link goes, who it is for). */
		itemMeta?: (item: T) => string;
		/** A blank item; its id is replaced when missing or already used. */
		newItem: () => T;
		/** From the server, by item id then field key. */
		problems?: ListProblems;
		/** Name of a hidden input holding the list as JSON. */
		name?: string;
		addLabel?: string;
		/** Prefix for element ids, when two editors share a page. */
		uid?: string;
		/** A set list (one item per known key): editing only, no add, move or archive. */
		fixed?: boolean;
	} = $props();

	/** A list this long gets the find field. */
	const FIND_FROM = 8;

	let open = $state<string | null>(null);
	let said = $state('');
	let touched = $state(false);
	let find = $state('');
	let root = $state<HTMLElement>();

	const live = $derived(items.filter((i) => !i.archived));
	const archived = $derived(items.filter((i) => i.archived));
	const shown = $derived(mergeProblems(touched ? validateItems(items, fields) : {}, problems));
	const json = $derived(JSON.stringify(items));
	// While the find field narrows the list the move buttons rest: "up" would mean past rows
	// you cannot see. The open row always stays, so typing in it never makes it vanish.
	const q = $derived(find.trim().toLowerCase());
	const visible = $derived(
		q
			? live.filter(
					(i) => i.id === open || `${title(i)} ${itemMeta?.(i) ?? ''}`.toLowerCase().includes(q)
				)
			: live
	);
	// Words and choices first, then the ticks together on their own rows, in the order given.
	const ordered = $derived([
		...fields.filter((f) => f.type !== 'checkbox'),
		...fields.filter((f) => f.type === 'checkbox')
	]);
	const firstCheck = $derived(fields.find((f) => f.type === 'checkbox'));
	const needLook = $derived(live.filter((i) => rowProblems(i.id)).length);

	function title(it: T): string {
		return itemLabel(it).trim() || 'Untitled';
	}

	function add() {
		const made = newItem();
		items = addItem(items, made);
		const id = items[items.length - 1].id;
		open = id;
		find = '';
		said = 'Item added.';
		tick().then(() =>
			root
				?.querySelector<HTMLElement>(
					`[data-row="${id}"] input, [data-row="${id}"] select, [data-row="${id}"] textarea`
				)
				?.focus()
		);
	}

	async function move(it: T, dir: -1 | 1) {
		items = moveItem(items, it.id, dir);
		said = moveWords(title(it), items, it.id);
		await tick();
		// Keep focus on the button just used; if it is now disabled, on the other one.
		const row = root?.querySelector<HTMLElement>(`[data-row="${it.id}"]`);
		const same = row?.querySelector<HTMLButtonElement>(`[data-move="${dir}"]:not(:disabled)`);
		const other = row?.querySelector<HTMLButtonElement>(`[data-move="${-dir}"]:not(:disabled)`);
		(same ?? other ?? row?.querySelector<HTMLElement>('[data-head]'))?.focus();
	}

	async function archive(it: T) {
		const label = title(it);
		items = archiveItem(items, it.id);
		if (open === it.id) open = null;
		said = `${label} archived. It is in the Archived list.`;
		touched = true;
		await tick();
		root?.querySelector<HTMLElement>('[data-add]')?.focus();
	}

	function restore(it: T) {
		items = restoreItem(items, it.id);
		said = `${title(it)} restored.`;
		open = it.id;
	}

	function set(it: T, f: ListField, v: unknown) {
		items = setField(items, it.id, f.key, v);
	}

	function rowProblems(id: string): number {
		return Object.keys(shown[id] ?? {}).length;
	}

	async function done(it: T) {
		open = null;
		await tick();
		root?.querySelector<HTMLElement>(`[data-row="${it.id}"] [data-head]`)?.focus();
	}
</script>

<div class="le" bind:this={root} onfocusout={() => (touched = true)}>
	{#if name}<input type="hidden" {name} value={json} />{/if}
	<p class="sr" role="status" aria-live="polite">{said}</p>

	<div class="panel">
		{#if live.length >= FIND_FROM}
			<div class="tools">
				<label class="find">
					<span class="sr">Find in this list</span>
					<Icon name="search" size={18} />
					<input
						type="search"
						placeholder="Find in this list"
						autocomplete="off"
						bind:value={find}
					/>
				</label>
				<p class="count">
					{#if q}{visible.length} of {live.length}{:else}{live.length} in this order{/if}{#if needLook}<span
							class="flag"
						>
							{needLook} need a look
						</span>{/if}
				</p>
			</div>
		{/if}

		<ol class="rows">
			{#each visible as it (it.id)}
				{@const isOpen = open === it.id}
				{@const bad = rowProblems(it.id)}
				{@const meta = itemMeta?.(it) ?? ''}
				<li class="row" class:open={isOpen} data-row={it.id} animate:listFlip>
					<div class="bar">
						<button
							type="button"
							class="head"
							data-head
							aria-expanded={isOpen}
							aria-controls="{uid}-{it.id}"
							onclick={() => (open = isOpen ? null : it.id)}
						>
							<span class="num" aria-hidden="true">{live.indexOf(it) + 1}</span>
							<span class="words">
								<span class="t">{title(it)}</span>
								{#if meta && !isOpen}<span class="m">{meta}</span>{/if}
							</span>
							{#if bad}<span class="flag">Needs a look</span>{/if}
							<span class="chev" aria-hidden="true"><Icon name="chevron" size={18} /></span>
						</button>
						{#if !fixed}<span class="acts">
								<IconButton
									icon="arrow-up"
									label="Move {title(it)} up"
									data-move="-1"
									disabled={!!q || !canMove(items, it.id, -1)}
									onclick={() => move(it, -1)}
								/>
								<IconButton
									icon="arrow-down"
									label="Move {title(it)} down"
									data-move="1"
									disabled={!!q || !canMove(items, it.id, 1)}
									onclick={() => move(it, 1)}
								/>
								<IconButton icon="inbox" label="Archive {title(it)}" onclick={() => archive(it)} />
							</span>{/if}
					</div>
					{#if isOpen}
						<div class="body" id="{uid}-{it.id}" in:rise>
							<div class="fields">
								{#each ordered as f (f.key)}
									{@const fid = `${uid}-${it.id}-${f.key}`}
									{@const err = shown[it.id]?.[f.key]}
									{#if f.type === 'checkbox'}
										<div class="f" class:first={f === firstCheck}>
											<Field
												type="checkbox"
												id={fid}
												label={f.label}
												hint={f.hint}
												error={err}
												checked={!!it[f.key]}
												onchange={(e: Event) =>
													set(it, f, (e.currentTarget as HTMLInputElement).checked)}
											/>
										</div>
									{:else if f.type === 'select'}
										<div class="f">
											<Field
												type="select"
												id={fid}
												label={f.label}
												hint={f.hint}
												error={err}
												options={f.options}
												value={String(it[f.key] ?? '')}
												onchange={(e: Event) =>
													set(it, f, (e.currentTarget as HTMLSelectElement).value)}
											/>
										</div>
									{:else}
										<div class="f" class:wide={f.type !== 'text' || (f.max ?? 99) > 12}>
											<Field
												type={f.type}
												id={fid}
												label={f.label}
												hint={f.hint}
												error={err}
												rows={f.type === 'textarea' ? 3 : undefined}
												maxlength={f.max}
												required={f.required}
												autocomplete="off"
												value={String(it[f.key] ?? '')}
												oninput={(e: Event) =>
													set(
														it,
														f,
														(e.currentTarget as HTMLInputElement | HTMLTextAreaElement).value
													)}
											/>
										</div>
									{/if}
								{/each}
							</div>
							<div class="foot">
								<Button variant="secondary" size="sm" onclick={() => done(it)}>Done</Button>
							</div>
						</div>
					{/if}
				</li>
			{:else}
				<li class="none">
					{#if q}
						<EmptyState variant="line" title="Nothing in this list matches “{find.trim()}”." />
					{:else}
						<EmptyState variant="line" title="This list is empty. “{addLabel}” starts it." />
					{/if}
				</li>
			{/each}
		</ol>

		{#if !fixed}
			<div class="add">
				<Button variant="quiet" icon="plus" data-add onclick={add}>{addLabel}</Button>
			</div>
		{/if}
	</div>

	{#if archived.length}
		<details class="arch">
			<summary>
				<span class="chev" aria-hidden="true"><Icon name="chevron" size={16} /></span>
				Archived ({archived.length})
			</summary>
			<ul>
				{#each archived as it (it.id)}
					<li>
						<span class="t">{title(it)}</span>
						<Button variant="quiet" size="sm" icon="resume" onclick={() => restore(it)}>
							Restore<span class="sr"> {title(it)}</span>
						</Button>
					</li>
				{/each}
			</ul>
		</details>
	{/if}
</div>

<style>
	.le {
		display: grid;
		gap: var(--s-3);
		min-width: 0;
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
		margin: 0;
	}
	/* One surface: tools, rows divided by a hairline, and the add row as its foot. */
	.panel {
		border: 1px solid var(--ln2);
		border-radius: var(--r-lg);
		background: var(--card);
		min-width: 0;
		overflow: clip;
	}
	.tools {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-4);
		padding: var(--s-2) var(--s-3);
		border-bottom: 1px solid var(--ln);
	}
	.find {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		flex: 1 1 14rem;
		min-width: 0;
		min-height: var(--btn-h);
		padding: 0 var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf2);
		color: var(--ink3);
	}
	.find:focus-within {
		outline: 2px solid var(--acc);
		outline-offset: 0;
	}
	.find input {
		flex: 1;
		min-width: 0;
		border: 0;
		outline: 0;
		background: transparent;
		color: var(--ink);
		font: inherit;
	}
	.count {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink3);
		font-variant-numeric: tabular-nums;
	}
	.rows {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.row {
		min-width: 0;
		border-bottom: 1px solid var(--ln);
		transition: background-color var(--dur-1) var(--press);
	}
	.row.open {
		background: color-mix(in srgb, var(--sf2) 55%, var(--card));
		box-shadow: inset 2px 0 0 var(--acc);
	}
	/* Narrow rows: the move and archive buttons wrap under the title instead of squeezing it. */
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1);
		padding-right: var(--s-2);
	}
	@media (hover: hover) {
		.row:not(.open) .bar:hover {
			background: color-mix(in srgb, var(--sf2) 45%, var(--card));
		}
		/* With a mouse the row tools wait for the row: sixteen rows of three icons is noise. */
		.acts {
			opacity: 0.35;
			transition: opacity var(--dur-1) var(--press);
		}
		.bar:hover .acts,
		.bar:focus-within .acts,
		.row.open .acts {
			opacity: 1;
		}
	}
	/* Phones: a closed row is its title; its tools show once it is open. */
	@media (max-width: 639.98px) {
		.row:not(.open) .acts {
			display: none;
		}
	}
	.head {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		flex: 1 1 18rem; /* wide enough that a phone puts the buttons on a second line, not beside a squeezed title */
		min-width: 0;
		min-height: var(--btn-h-lg);
		padding: var(--s-2) var(--s-3);
		border: 0;
		background: transparent;
		color: var(--ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.head:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	.num {
		flex: none;
		min-width: 1.5rem;
		color: var(--ink3);
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
		text-align: right;
	}
	.words {
		display: grid;
		flex: 1;
		min-width: 0;
	}
	.t {
		min-width: 0;
		font-weight: var(--w-medium);
		overflow-wrap: break-word;
	}
	.row.open .t {
		font-weight: var(--w-semi);
	}
	.m {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: var(--t-sm);
		color: var(--ink3);
	}
	.flag {
		flex: none;
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		color: var(--badink);
		background: var(--badbg);
		padding: var(--s-h) var(--s-2);
		border-radius: var(--r-sm);
	}
	.chev {
		display: inline-flex;
		flex: none;
		color: var(--ink3);
		transform: rotate(90deg);
		transition: transform var(--dur-2) var(--press);
	}
	.open .chev,
	.arch[open] .chev {
		transform: rotate(-90deg);
	}
	.acts {
		display: inline-flex;
		flex: none;
		margin-left: auto;
	}
	.body {
		padding: var(--s-2) var(--s-4) var(--s-4);
	}
	/* Short choices pair up when the row has the room; words and addresses take the line. */
	.fields {
		display: grid;
		gap: var(--s-4);
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 13rem), 1fr));
		align-items: start;
	}
	.f {
		min-width: 0;
	}
	.f.first {
		grid-column-start: 1;
	}
	.f.wide {
		grid-column: 1 / -1;
	}
	.foot {
		display: flex;
		justify-content: flex-end;
		margin-top: var(--s-4);
	}
	.none {
		color: var(--ink2);
		padding: var(--s-3) var(--s-4);
		border-bottom: 1px solid var(--ln);
	}
	.add {
		padding: var(--s-1h) var(--s-2);
	}
	.arch summary {
		cursor: pointer;
		min-height: var(--btn-h);
		display: flex;
		align-items: center;
		gap: var(--s-1h);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--ink2);
		list-style: none;
	}
	.arch summary::-webkit-details-marker {
		display: none;
	}
	.arch summary:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.arch ul {
		display: grid;
		gap: var(--s-1);
		margin: 0;
		padding: 0 0 0 var(--s-5);
		list-style: none;
	}
	.arch li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		color: var(--ink2);
	}
	@media (prefers-reduced-motion: reduce) {
		.chev,
		.row,
		.acts {
			transition: none;
		}
	}
</style>
