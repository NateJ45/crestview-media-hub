<script lang="ts">
	// The page editor's sections, in page order (DESIGN.md "Page editor"): one row each with the
	// block's drawn picture, its name and its first words on ONE line (never a wrapped table
	// cell), and a state word when it is hidden or needs fixing. A press on the row opens its
	// fields. Order changes three ways, never drag-only: drag the grip (mouse), the up and down
	// buttons, or the "More" menu (which also hides and removes); a right-click or long press
	// opens the same menu.
	import { flip } from 'svelte/animate';
	import { IconButton, Menu } from '#lib/components/ui/index.js';
	import { contextMenu } from '#lib/components/ui/context-menu.svelte.js';
	import Icon from '#lib/components/Icon.svelte';
	import type { BlockType } from '#lib/blocks/types.js';
	import BlockGlyph from './BlockGlyph.svelte';

	export type SectionRow = {
		i: number;
		id: string;
		type: BlockType;
		label: string;
		words: string;
		hidden: boolean;
		problem: boolean;
	};

	let {
		rows,
		selected = null,
		page,
		onedit,
		onmove,
		onreorder,
		ontoggle,
		onremove
	}: {
		rows: SectionRow[];
		selected?: number | null;
		/** The page's name, for the list's accessible name. */
		page: string;
		onedit: (i: number) => void;
		onmove: (i: number, by: -1 | 1) => void;
		/** Dragged: take the row at `from` and put it where `to` is. */
		onreorder: (from: number, to: number) => void;
		ontoggle: (i: number) => void;
		onremove: (i: number) => void;
	} = $props();

	let dragFrom = $state<number | null>(null);
	let dropAt = $state<number | null>(null);
	let armed = $state<number | null>(null);
	let said = $state('');

	const reduced = () =>
		typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

	function move(r: SectionRow, by: -1 | 1) {
		onmove(r.i, by);
		said = `${r.label} is now section ${r.i + 1 + by} of ${rows.length}.`;
	}

	const items = (r: SectionRow) => [
		{ label: 'Edit', onselect: () => onedit(r.i) },
		...(r.i > 0 ? [{ label: 'Move up', onselect: () => move(r, -1) }] : []),
		...(r.i < rows.length - 1 ? [{ label: 'Move down', onselect: () => move(r, 1) }] : []),
		{
			label: r.hidden ? 'Show on the page' : 'Hide from the page',
			onselect: () => ontoggle(r.i)
		},
		{ label: 'Remove', danger: true, onselect: () => onremove(r.i) }
	];
	const ctx = (r: SectionRow) => ({
		label: `Section ${r.i + 1}, ${r.label}`,
		groups: [
			[{ label: 'Edit', icon: 'edit' as const, onselect: () => onedit(r.i) }],
			[
				r.i > 0 && { label: 'Move up', icon: 'arrow-up' as const, onselect: () => move(r, -1) },
				r.i < rows.length - 1 && {
					label: 'Move down',
					icon: 'arrow-down' as const,
					onselect: () => move(r, 1)
				},
				{
					label: r.hidden ? 'Show on the page' : 'Hide from the page',
					icon: r.hidden ? ('eye' as const) : ('eye-off' as const),
					onselect: () => ontoggle(r.i)
				}
			],
			[{ label: 'Remove', icon: 'trash' as const, danger: true, onselect: () => onremove(r.i) }]
		]
	});

	function over(e: DragEvent, i: number) {
		if (dragFrom === null) return;
		e.preventDefault();
		const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
		dropAt = e.clientY < box.top + box.height / 2 ? i : i + 1;
	}
	function drop(e: DragEvent) {
		e.preventDefault();
		if (dragFrom !== null && dropAt !== null) {
			const to = dropAt > dragFrom ? dropAt - 1 : dropAt;
			if (to !== dragFrom) {
				said = `${rows[dragFrom].label} is now section ${to + 1} of ${rows.length}.`;
				onreorder(dragFrom, to);
			}
		}
		dragFrom = dropAt = armed = null;
	}
</script>

<ol class="sl" aria-label="Sections of {page}, in page order">
	{#each rows as r (r.id)}
		<li
			class="row"
			class:on={selected === r.i}
			class:off={r.hidden}
			class:dragging={dragFrom === r.i}
			class:before={dropAt === r.i && dragFrom !== null}
			class:after={dropAt === r.i + 1 && r.i === rows.length - 1 && dragFrom !== null}
			draggable={armed === r.i}
			ondragstart={(e) => {
				dragFrom = r.i;
				e.dataTransfer?.setData('text/plain', r.label);
				if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
			}}
			ondragover={(e) => over(e, r.i)}
			ondrop={drop}
			ondragend={() => (dragFrom = dropAt = armed = null)}
			use:contextMenu={() => ctx(r)}
			animate:flip={{ duration: reduced() ? 0 : 180 }}
		>
			<span
				class="grip"
				aria-hidden="true"
				onpointerdown={() => (armed = r.i)}
				onpointerup={() => (armed = null)}
			>
				<svg viewBox="0 0 8 14" width="8" height="14">
					<circle cx="2" cy="2" r="1.2" /><circle cx="6" cy="2" r="1.2" />
					<circle cx="2" cy="7" r="1.2" /><circle cx="6" cy="7" r="1.2" />
					<circle cx="2" cy="12" r="1.2" /><circle cx="6" cy="12" r="1.2" />
				</svg>
			</span>
			<button
				type="button"
				class="open"
				id="edit-{r.i}"
				aria-current={selected === r.i ? 'true' : undefined}
				onclick={() => onedit(r.i)}
			>
				<BlockGlyph type={r.type} muted={r.hidden} />
				<span class="words">
					<span class="t">
						<span class="n">{r.i + 1}</span>{r.label}<span class="visually-hidden">. Edit.</span>
					</span>
					{#if r.problem}
						<span class="m bad"><Icon name="alert" size={14} />Needs fixing</span>
					{:else if r.hidden}
						<span class="m"><Icon name="eye-off" size={14} />Hidden from the page</span>
					{:else if r.words}
						<span class="m w">{r.words}</span>
					{:else}
						<span class="m w">Fills itself in</span>
					{/if}
				</span>
			</button>
			<span class="tools">
				<span class="updown">
					<IconButton
						icon="arrow-up"
						label="Move {r.label} up"
						disabled={r.i === 0}
						onclick={() => move(r, -1)}
					/>
					<IconButton
						icon="arrow-down"
						label="Move {r.label} down"
						disabled={r.i === rows.length - 1}
						onclick={() => move(r, 1)}
					/>
				</span>
				<Menu icon="more" label="More for section {r.i + 1}, {r.label}" items={items(r)} />
			</span>
		</li>
	{/each}
</ol>
<p class="visually-hidden" aria-live="polite">{said}</p>

<style>
	.sl {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.row {
		position: relative;
		display: flex;
		align-items: center;
		min-width: 0;
		border-bottom: 1px solid var(--ln);
		background: var(--card);
	}
	.row.on {
		background: color-mix(in srgb, var(--sf2) 55%, var(--card));
		box-shadow: inset 2px 0 0 var(--acc);
	}
	.row.dragging {
		opacity: 0.4; /* raw-ok: the row being carried, still readable */
	}
	/* Where a carried row would land: one accent line, above the row (or under the last). */
	.row.before::before,
	.row.after::after {
		content: '';
		position: absolute;
		left: 0;
		right: 0;
		height: 2px;
		background: var(--acc);
		z-index: 1;
	}
	.row.before::before {
		top: -1px;
	}
	.row.after::after {
		bottom: -1px;
	}
	.grip {
		display: none;
		flex: none;
		align-items: center;
		justify-content: center;
		align-self: stretch;
		width: var(--s-5);
		color: var(--ink3);
		cursor: grab;
		touch-action: none;
	}
	.grip svg {
		fill: currentColor;
	}
	.open {
		display: flex;
		flex: 1;
		align-items: center;
		gap: var(--s-3);
		min-width: 0;
		min-height: var(--row-list);
		padding: var(--s-2) var(--s-2) var(--s-2) var(--s-3);
		border: 0;
		background: transparent;
		color: var(--ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.open:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	.words {
		display: grid;
		flex: 1;
		min-width: 0;
	}
	.t,
	.m {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.t {
		font-weight: var(--w-medium);
	}
	.on .t {
		font-weight: var(--w-semi);
	}
	.n {
		display: inline-block;
		min-width: 1.25rem; /* raw-ok: two tabular digits, so one and two digit rows line up */
		margin-right: var(--s-1);
		color: var(--ink3);
		font-size: var(--t-sm);
		font-weight: var(--w-regular);
		font-variant-numeric: tabular-nums;
	}
	.m {
		display: flex;
		align-items: center;
		gap: var(--s-1);
		font-size: var(--t-sm);
		color: var(--ink3);
	}
	.m.w {
		display: block;
	}
	.off .t {
		color: var(--ink2);
	}
	.m.bad {
		color: var(--badink);
		font-weight: var(--w-semi);
	}
	.tools {
		display: inline-flex;
		flex: none;
		align-items: center;
		padding-right: var(--s-1);
	}
	.updown {
		display: none;
	}
	@media (hover: hover) and (pointer: fine) {
		.grip {
			display: inline-flex;
		}
		.open {
			padding-left: 0;
		}
		.updown {
			display: inline-flex;
		}
		.row:not(.on):hover {
			background: color-mix(in srgb, var(--sf2) 45%, var(--card));
		}
		/* With a mouse the tools wait for the row: thirteen rows of three icons is noise. */
		.grip,
		.tools {
			opacity: 0.3; /* raw-ok: resting row tools, as in ListEditor */
			transition: opacity var(--dur-1) var(--press);
		}
		.row:hover .grip,
		.row:hover .tools,
		.row:focus-within .tools,
		.row.on .tools {
			opacity: 1;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.grip,
		.tools {
			transition: none;
		}
	}
</style>
