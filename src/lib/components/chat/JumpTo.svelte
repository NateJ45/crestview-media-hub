<script lang="ts">
	// The quick switcher (Ctrl or Cmd K inside Chat, or the "Jump to" button): a search field and a
	// list of "Mentions and replies" plus every room, each with its group. Arrow keys move, Enter
	// opens, Esc closes. Focus stays in the field; the list is a listbox driven by
	// aria-activedescendant.
	import { goto } from '$app/navigation';
	import { MENTIONS_HREF, groupRooms, roomHref, roomSem, type RoomItem } from '#lib/chat-ui.js';
	import Icon from '../Icon.svelte';
	import IconTile from '../ui/IconTile.svelte';
	import Field from '../ui/Field.svelte';
	import Sheet from '../ui/Sheet.svelte';

	let { open = $bindable(false), rooms }: { open?: boolean; rooms: RoomItem[] } = $props();

	const uid = $props.id();
	let q = $state('');
	let active = $state(0);

	interface Option {
		key: string;
		label: string;
		group: string;
		href: string;
		unread: number;
		/** The room's tile (a semantics key). */
		sem: string;
	}

	const all = $derived.by<Option[]>(() => {
		const { groups, other, ask } = groupRooms(rooms);
		const out: Option[] = [
			{
				key: 'mentions',
				label: 'Mentions and replies',
				group: '',
				href: MENTIONS_HREF,
				unread: 0,
				sem: 'chat-mentions'
			}
		];
		if (ask)
			out.push({
				key: ask.id,
				label: ask.label,
				group: '',
				href: roomHref(ask.id),
				unread: ask.unread,
				sem: roomSem(ask)
			});
		for (const g of groups)
			for (const r of g.rooms)
				out.push({
					key: r.id,
					label: r.label,
					group: g.label,
					href: roomHref(r.id),
					unread: r.unread,
					sem: roomSem(r)
				});
		for (const r of other)
			out.push({
				key: r.id,
				label: r.label,
				group: 'Other teams',
				href: roomHref(r.id),
				unread: r.unread,
				sem: roomSem(r)
			});
		return out;
	});
	const shown = $derived.by(() => {
		const n = q.trim().toLowerCase();
		return n ? all.filter((o) => `${o.label} ${o.group}`.toLowerCase().includes(n)) : all;
	});

	$effect(() => {
		if (open) {
			q = '';
			active = 0;
			// Sheet opens after this effect; focus the field once it is in the top layer.
			setTimeout(() => document.getElementById(`${uid}-q`)?.focus(), 50); // raw-ok: waits for the dialog to open, not a style
		}
	});
	$effect(() => {
		void q;
		active = 0;
	});

	function choose(o: Option | undefined) {
		if (!o) return;
		open = false;
		void goto(o.href);
	}

	function keydown(e: KeyboardEvent) {
		if (e.key === 'ArrowDown') {
			e.preventDefault();
			if (shown.length) active = (active + 1) % shown.length;
		} else if (e.key === 'ArrowUp') {
			e.preventDefault();
			if (shown.length) active = (active - 1 + shown.length) % shown.length;
		} else if (e.key === 'Enter') {
			e.preventDefault();
			choose(shown[active]);
		}
	}

	$effect(() => {
		void active;
		document.getElementById(`${uid}-o${active}`)?.scrollIntoView({ block: 'nearest' });
	});
</script>

<Sheet bind:open title="Jump to" width="narrow">
	<div class="jump" role="presentation" onkeydown={keydown}>
		<Field
			id="{uid}-q"
			label="Find a room"
			type="search"
			hideLabel
			bind:value={q}
			placeholder="Find a room"
			role="combobox"
			aria-expanded="true"
			aria-controls="{uid}-l"
			aria-activedescendant={shown.length ? `${uid}-o${active}` : undefined}
			autocomplete="off"
		/>
		{#if shown.length}
			<ul class="list" id="{uid}-l" role="listbox" aria-label="Rooms">
				{#each shown as o, i (o.key)}
					<li
						id="{uid}-o{i}"
						role="option"
						aria-selected={i === active}
						class="opt"
						class:on={i === active}
						onpointerdown={(e) => {
							e.preventDefault();
							choose(o);
						}}
					>
						<IconTile sem={o.sem} size="sm" />
						<span class="label">{o.label}</span>
						{#if o.group}<span class="group">{o.group}</span>{/if}
						{#if o.unread}
							<span class="pill">{o.unread}<span class="visually-hidden"> unread</span></span>
						{/if}
						<span class="enter" class:show={i === active} aria-hidden="true">
							<Icon name="arrow-right" size={14} />
						</span>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="none">No room has that name.</p>
		{/if}
	</div>
	{#snippet footer()}
		<p class="hint">
			<kbd>↑</kbd><kbd>↓</kbd> to move · <kbd>Enter</kbd> to open · <kbd>Esc</kbd> to close
		</p>
	{/snippet}
</Sheet>

<style>
	.jump {
		display: grid;
		gap: var(--s-3);
		width: 100%;
	}
	.list {
		display: grid;
		gap: var(--s-h);
		max-height: calc(var(--s-16) * 5);
		margin: 0 calc(var(--s-1) * -1);
		padding: 0;
		overflow-y: auto;
		list-style: none;
	}
	/* A row: tile, name, its group, a count, and an arrow on the one Enter will open. */
	.opt {
		display: flex;
		align-items: center;
		gap: var(--s-2h);
		min-height: var(--input-h);
		padding: var(--s-1) var(--s-2);
		border-radius: var(--r-sm);
		cursor: pointer;
		transition: background var(--dur-1) var(--ease-out);
	}
	.opt:hover {
		background: var(--sf2);
	}
	.opt.on {
		background: var(--accbg);
		color: var(--acc);
	}
	.label {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		font-size: var(--t-base);
		font-weight: var(--w-medium);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.group {
		color: var(--ink2);
		font-size: var(--t-xs);
	}
	.opt.on .group {
		color: inherit;
	}
	.pill {
		display: grid;
		place-items: center;
		min-width: var(--s-5);
		height: var(--s-5);
		padding: 0 var(--s-1h);
		border-radius: var(--r-pill);
		background: var(--ink);
		color: var(--card);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		font-variant-numeric: tabular-nums;
		line-height: var(--lh-none);
	}
	.enter {
		display: inline-grid;
		opacity: 0;
		transform: translateX(calc(var(--s-1) * -1));
		transition:
			opacity var(--dur-1) var(--ease-out),
			transform var(--dur-1) var(--ease-out);
	}
	.enter.show {
		opacity: 1;
		transform: none;
	}
	.none {
		margin: 0;
		padding: var(--s-4) 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		text-align: center;
	}
	.hint {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-xs);
	}
	kbd {
		display: inline-block;
		min-width: var(--s-5);
		margin-inline-end: var(--s-1);
		padding: 0 var(--s-1);
		border-radius: var(--r-xs);
		background: var(--card);
		box-shadow: var(--ring-firm);
		color: var(--ink);
		font: inherit;
		font-size: var(--t-xs);
		text-align: center;
	}
	@media (pointer: coarse) {
		.opt {
			min-height: var(--tap);
		}
		.hint,
		.enter {
			display: none;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.opt,
		.enter {
			transition: none;
		}
	}
</style>
