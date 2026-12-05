<script lang="ts" generics="T extends ListItem">
	// A list of typed items you add to, edit in place, put in order and archive (training
	// links, the order of service). One row is open at a time; each row has Move up, Move down
	// and Archive as buttons (no dragging needed, WCAG 2.5.7). Archive never deletes: the item
	// moves to a closed "Archived" list with Restore. A polite live region says where a moved
	// item landed, and focus stays on the item you moved. With `name`, a hidden input carries the
	// whole list as JSON for a plain form action. Problems from the server show beside the field.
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
		newItem,
		problems,
		name,
		addLabel = 'Add an item',
		uid = 'le'
	}: {
		items: T[];
		fields: ListField[];
		/** A row's title when it is closed. */
		itemLabel: (item: T) => string;
		/** A blank item; its id is replaced when missing or already used. */
		newItem: () => T;
		/** From the server, by item id then field key. */
		problems?: ListProblems;
		/** Name of a hidden input holding the list as JSON. */
		name?: string;
		addLabel?: string;
		/** Prefix for element ids, when two editors share a page. */
		uid?: string;
	} = $props();

	let open = $state<string | null>(null);
	let said = $state('');
	let touched = $state(false);
	let root = $state<HTMLElement>();

	const live = $derived(items.filter((i) => !i.archived));
	const archived = $derived(items.filter((i) => i.archived));
	const shown = $derived(mergeProblems(touched ? validateItems(items, fields) : {}, problems));
	const json = $derived(JSON.stringify(items));

	function title(it: T): string {
		return itemLabel(it).trim() || 'Untitled';
	}

	function add() {
		const made = newItem();
		items = addItem(items, made);
		const id = items[items.length - 1].id;
		open = id;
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
</script>

<div class="le" bind:this={root} onfocusout={() => (touched = true)}>
	{#if name}<input type="hidden" {name} value={json} />{/if}
	<p class="sr" role="status" aria-live="polite">{said}</p>

	<ol class="rows">
		{#each live as it, n (it.id)}
			{@const isOpen = open === it.id}
			{@const bad = rowProblems(it.id)}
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
						<span class="num" aria-hidden="true">{n + 1}</span>
						<span class="t">{title(it)}</span>
						{#if bad}<span class="flag">Needs a look</span>{/if}
						<span class="chev" aria-hidden="true"><Icon name="chevron" size={18} /></span>
					</button>
					<span class="acts">
						<IconButton
							icon="arrow-up"
							label="Move {title(it)} up"
							data-move="-1"
							disabled={!canMove(items, it.id, -1)}
							onclick={() => move(it, -1)}
						/>
						<IconButton
							icon="arrow-down"
							label="Move {title(it)} down"
							data-move="1"
							disabled={!canMove(items, it.id, 1)}
							onclick={() => move(it, 1)}
						/>
						<IconButton icon="inbox" label="Archive {title(it)}" onclick={() => archive(it)} />
					</span>
				</div>
				{#if isOpen}
					<div class="body" id="{uid}-{it.id}" in:rise>
						{#each fields as f (f.key)}
							{@const fid = `${uid}-${it.id}-${f.key}`}
							{@const err = shown[it.id]?.[f.key]}
							{#if f.type === 'checkbox'}
								<Field
									type="checkbox"
									id={fid}
									label={f.label}
									hint={f.hint}
									error={err}
									checked={!!it[f.key]}
									onchange={(e: Event) => set(it, f, (e.currentTarget as HTMLInputElement).checked)}
								/>
							{:else if f.type === 'select'}
								<Field
									type="select"
									id={fid}
									label={f.label}
									hint={f.hint}
									error={err}
									options={f.options}
									value={String(it[f.key] ?? '')}
									onchange={(e: Event) => set(it, f, (e.currentTarget as HTMLSelectElement).value)}
								/>
							{:else}
								<Field
									type={f.type}
									id={fid}
									label={f.label}
									hint={f.hint}
									error={err}
									rows={f.type === 'textarea' ? 4 : undefined}
									maxlength={f.max}
									required={f.required}
									autocomplete="off"
									value={String(it[f.key] ?? '')}
									oninput={(e: Event) =>
										set(it, f, (e.currentTarget as HTMLInputElement | HTMLTextAreaElement).value)}
								/>
							{/if}
						{/each}
					</div>
				{/if}
			</li>
		{:else}
			<li class="none"><EmptyState variant="line" title="Nothing here yet." /></li>
		{/each}
	</ol>

	<div class="add">
		<Button variant="secondary" icon="plus" data-add onclick={add}>{addLabel}</Button>
	</div>

	{#if archived.length}
		<details class="arch">
			<summary>Archived ({archived.length})</summary>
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
	.rows {
		display: grid;
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.row {
		border: 1px solid var(--ln2);
		border-radius: var(--r-sm);
		background: var(--card);
		min-width: 0;
		transition: border-color var(--dur-1) var(--press);
	}
	.row.open {
		border-color: var(--acc);
	}
	/* Narrow rows: the move and archive buttons wrap under the title instead of squeezing it. */
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1);
		padding-right: var(--s-2);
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
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-weight: var(--w-semi);
		text-align: left;
		cursor: pointer;
	}
	.head:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	.num {
		display: grid;
		place-items: center;
		min-width: 1.75rem;
		height: 1.75rem;
		border-radius: 50%;
		background: var(--sf2);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-variant-numeric: tabular-nums;
	}
	.t {
		flex: 1;
		min-width: 0;
		overflow-wrap: break-word;
	}
	.flag {
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		color: var(--badink);
		background: var(--badbg);
		padding: var(--s-h) var(--s-2);
		border-radius: var(--r-sm);
	}
	.chev {
		display: inline-flex;
		color: var(--ink3);
		transition: transform var(--dur-2, 200ms) var(--press);
	}
	.open .chev {
		transform: rotate(180deg);
	}
	.acts {
		display: inline-flex;
		flex: none;
		margin-left: auto;
	}
	.body {
		display: grid;
		gap: var(--s-3);
		padding: var(--s-3);
		border-top: 1px solid var(--ln);
	}
	.none {
		color: var(--ink2);
		padding: var(--s-3);
	}
	.arch summary {
		cursor: pointer;
		min-height: var(--btn-h);
		display: flex;
		align-items: center;
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	.arch summary:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.arch ul {
		display: grid;
		gap: var(--s-1);
		margin: 0;
		padding: 0;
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
		.row {
			transition: none;
		}
	}
</style>
