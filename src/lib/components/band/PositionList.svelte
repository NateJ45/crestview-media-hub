<script lang="ts">
	// The band's positions as one compact editable list (docs/DESIGN.md "Band setup list"): a grip
	// to drag a row, Move up and Move down buttons (the keyboard and button way, WCAG 2.5.7), the
	// name and the kind in the row, a "More" menu (also the row's right-click menu) with Put away,
	// and ONE Save for the card. Nothing writes while you type: Save sends only the rows that
	// changed (with what you saw as `was`, so a stale row comes back marked), the new order and the
	// ones put away; a refused row shows its words under its own name field.
	import { tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { Button, Field, IconButton, Menu } from '#lib/components/ui/index.js';
	import { contextMenu } from '#lib/components/ui/context-menu.svelte.js';
	import { afterAction } from '#lib/editor/after-action.js';

	type Row = { id: string; name: string; kind: string; wasName: string; wasKind: string };

	let {
		positions,
		kinds
	}: {
		positions: { id: string; name: string; kind: string }[];
		kinds: { value: string; label: string }[];
	} = $props();

	const fresh = (list: typeof positions): Row[] =>
		list.map((p) => ({ id: p.id, name: p.name, kind: p.kind, wasName: p.name, wasKind: p.kind }));

	// svelte-ignore state_referenced_locally
	let rows = $state<Row[]>(fresh(positions));
	let away = $state<string[]>([]);
	let problems = $state<Record<string, string>>({});
	let saving = $state(false);
	let said = $state('');
	let dragging = $state<string | null>(null);
	let listEl = $state<HTMLElement>();

	const startOrder = $derived(positions.map((p) => p.id));
	const orderChanged = $derived(rows.map((r) => r.id).join() !== startOrder.join());
	const edited = $derived(rows.filter((r) => r.name !== r.wasName || r.kind !== r.wasKind));
	const dirty = $derived(orderChanged || edited.length > 0 || away.length > 0);
	const livePos = (id: string) =>
		rows.filter((r) => !away.includes(r.id)).findIndex((r) => r.id === id);
	const liveCount = $derived(rows.filter((r) => !away.includes(r.id)).length);

	const payload = $derived({
		edits: JSON.stringify(edited.filter((r) => !away.includes(r.id)).map((r) => ({ ...r }))),
		order: orderChanged ? JSON.stringify(rows.map((r) => r.id)) : '[]',
		away: JSON.stringify(away)
	});

	function discard() {
		rows = fresh(positions);
		away = [];
		problems = {};
		said = 'Changes discarded.';
	}

	async function move(id: string, dir: -1 | 1) {
		const at = rows.findIndex((r) => r.id === id);
		// Skip over rows already marked to put away, so "up" means up on screen.
		let to = at + dir;
		while (to >= 0 && to < rows.length && away.includes(rows[to].id)) to += dir;
		if (to < 0 || to >= rows.length) return;
		const next = [...rows];
		[next[at], next[to]] = [next[to], next[at]];
		rows = next;
		said = `${rows[to].name || 'Position'} moved to place ${livePos(id) + 1} of ${liveCount}.`;
		await tick();
		const row = listEl?.querySelector<HTMLElement>(`[data-row="${id}"]`);
		const same = row?.querySelector<HTMLButtonElement>(`[data-move="${dir}"]:not(:disabled)`);
		const other = row?.querySelector<HTMLButtonElement>(`[data-move="${-dir}"]:not(:disabled)`);
		(same ?? other)?.focus();
	}

	function putAway(id: string) {
		if (!away.includes(id)) away = [...away, id];
		said = 'Marked to put away when you save.';
	}
	function bringBack(id: string) {
		away = away.filter((a) => a !== id);
		said = 'Kept.';
	}

	// Dragging by the grip: the pointer moves the row past whichever neighbour it crosses.
	function grab(e: PointerEvent, id: string) {
		if (e.button !== 0) return;
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		dragging = id;
	}
	function drag(e: PointerEvent) {
		if (!dragging || !listEl) return;
		const els = [...listEl.querySelectorAll<HTMLElement>('[data-row]')];
		const at = rows.findIndex((r) => r.id === dragging);
		for (const [i, el] of els.entries()) {
			const r = el.getBoundingClientRect();
			if (e.clientY >= r.top && e.clientY <= r.bottom) {
				if (i !== at && !away.includes(rows[i].id)) {
					const next = [...rows];
					const [item] = next.splice(at, 1);
					next.splice(i, 0, item);
					rows = next;
				}
				break;
			}
		}
	}
	function drop() {
		if (!dragging) return;
		said = `Moved to place ${livePos(dragging) + 1} of ${liveCount}.`;
		dragging = null;
	}

	const menuFor = (r: Row) => ({
		label: r.name || 'Position',
		groups: [
			[
				{
					label: 'Move up',
					icon: 'arrow-up' as const,
					disabled: livePos(r.id) === 0 ? 'Already first' : undefined,
					onselect: () => move(r.id, -1)
				},
				{
					label: 'Move down',
					icon: 'arrow-down' as const,
					disabled: livePos(r.id) === liveCount - 1 ? 'Already last' : undefined,
					onselect: () => move(r.id, 1)
				}
			],
			[{ label: 'Put away', icon: 'close' as const, danger: true, onselect: () => putAway(r.id) }]
		]
	});

	const submit: SubmitFunction = () => {
		saving = true;
		return async ({ result, update }) => {
			saving = false;
			let bad: Record<string, string> | null = null;
			await afterAction({
				result,
				update,
				refresh: () => invalidateAll(),
				onSuccess: (d) => (bad = (d.problems ?? {}) as Record<string, string>)
			});
			if (!bad) return;
			// Let the fresh list reach the props first; it is then the truth. A refused row keeps
			// what was typed, compared with what is stored now.
			await tick();
			const refused = bad as Record<string, string>;
			const keep = new Map(rows.filter((r) => refused[r.id]).map((r) => [r.id, r]));
			rows = fresh(positions).map((r) => {
				const k = keep.get(r.id);
				return k ? { ...k, wasName: r.name, wasKind: r.kind } : r;
			});
			away = away.filter((id) => refused[id]);
			problems = refused;
		};
	};
</script>

<form method="POST" action="?/savePositions" use:enhance={submit} class="pl">
	<input type="hidden" name="edits" value={payload.edits} />
	<input type="hidden" name="order" value={payload.order} />
	<input type="hidden" name="away" value={payload.away} />

	<ul class="pl-list ui-list" bind:this={listEl}>
		{#each rows as r (r.id)}
			{@const gone = away.includes(r.id)}
			<li
				class="pl-row"
				class:gone
				class:drag={dragging === r.id}
				data-row={r.id}
				use:contextMenu={() => (gone ? null : menuFor(r))}
			>
				{#if gone}
					<p class="pl-gone">
						<strong>{r.wasName}</strong> will be put away when you save.
						{#if problems[r.id]}<span class="pl-err" role="alert">{problems[r.id]}</span>{/if}
					</p>
					<Button type="button" variant="quiet" size="sm" onclick={() => bringBack(r.id)}>
						Keep it
					</Button>
				{:else}
					<button
						type="button"
						class="pl-grip"
						aria-label={`Drag ${r.name || 'position'} to move it. Or use the arrow buttons.`}
						onpointerdown={(e) => grab(e, r.id)}
						onpointermove={drag}
						onpointerup={drop}
						onpointercancel={drop}
						tabindex="-1"
					>
						<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
							<circle cx="5.5" cy="3.5" r="1.3" fill="currentColor" />
							<circle cx="10.5" cy="3.5" r="1.3" fill="currentColor" />
							<circle cx="5.5" cy="8" r="1.3" fill="currentColor" />
							<circle cx="10.5" cy="8" r="1.3" fill="currentColor" />
							<circle cx="5.5" cy="12.5" r="1.3" fill="currentColor" />
							<circle cx="10.5" cy="12.5" r="1.3" fill="currentColor" />
						</svg>
					</button>
					<div class="pl-name">
						<Field
							id={`pn-${r.id}`}
							label={`Name of ${r.wasName}`}
							hideLabel
							bind:value={r.name}
							error={problems[r.id] ?? null}
						/>
					</div>
					<div class="pl-kind">
						<Field
							type="select"
							id={`pk-${r.id}`}
							label={`Kind of ${r.wasName}`}
							hideLabel
							bind:value={r.kind}
							options={kinds}
						/>
					</div>
					<div class="pl-tools">
						<span data-move="-1" class="pl-mv">
							<IconButton
								icon="arrow-up"
								label={`Move ${r.name || 'position'} up`}
								disabled={livePos(r.id) === 0}
								data-move="-1"
								onclick={() => move(r.id, -1)}
							/>
						</span>
						<span class="pl-mv">
							<IconButton
								icon="arrow-down"
								label={`Move ${r.name || 'position'} down`}
								disabled={livePos(r.id) === liveCount - 1}
								data-move="1"
								onclick={() => move(r.id, 1)}
							/>
						</span>
						<Menu
							icon="more"
							label={`More for ${r.name || 'position'}`}
							items={[{ label: 'Put away', danger: true, onselect: () => putAway(r.id) }]}
						/>
					</div>
				{/if}
			</li>
		{/each}
	</ul>

	<div class="cluster pl-bar">
		<Button type="submit" busy={saving} disabled={!dirty}>Save positions</Button>
		<Button type="button" variant="quiet" disabled={!dirty || saving} onclick={discard}>
			Discard changes
		</Button>
		{#if dirty}<span class="adm-meta">Not saved yet.</span>{/if}
	</div>
	<p class="visually-hidden" role="status">{said}</p>
</form>

<style>
	.pl {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	.pl-row {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		grid-template-areas:
			'grip name name'
			'. kind kind'
			'. tools tools';
		align-items: start;
		gap: var(--s-2) var(--s-2);
		padding: var(--s-2) 0;
		background: var(--sf);
		transition:
			background-color var(--dur-1) var(--press),
			box-shadow var(--dur-1) var(--press);
	}
	.pl-row.drag {
		background: var(--sf2);
		box-shadow: var(--e-1);
	}
	.pl-row.gone {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		color: var(--ink2);
	}
	.pl-gone {
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
	}
	.pl-err {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.pl-grip {
		grid-area: grip;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: var(--icon-btn);
		height: var(--btn-h);
		padding: 0;
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink2);
		cursor: grab;
		touch-action: none;
	}
	.pl-grip:hover {
		background: var(--sf2);
		color: var(--ink);
	}
	.pl-row.drag .pl-grip {
		cursor: grabbing;
	}
	.pl-name {
		grid-area: name;
		min-width: 0;
	}
	.pl-kind {
		grid-area: kind;
		min-width: 0;
	}
	.pl-tools {
		grid-area: tools;
		display: flex;
		align-items: center;
		min-height: var(--btn-h);
		gap: var(--s-1);
	}
	.pl-mv {
		display: inline-flex;
	}
	@media (min-width: 480px) {
		.pl-row {
			grid-template-areas:
				'grip name tools'
				'. kind kind';
		}
	}
	@media (min-width: 640px) {
		.pl-row {
			grid-template-columns: auto minmax(0, 2fr) minmax(0, 1fr) auto;
			grid-template-areas: 'grip name kind tools';
		}
	}
	.pl-bar {
		padding-top: var(--s-1);
	}
	@media (prefers-reduced-motion: reduce) {
		.pl-row {
			transition: none;
		}
	}
</style>
