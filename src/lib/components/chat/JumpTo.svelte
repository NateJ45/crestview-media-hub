<script lang="ts">
	// The quick switcher (Ctrl or Cmd K inside Chat, or the "Browse rooms" button): one search
	// field over rooms, direct messages and people. Before typing, the room you were in comes first
	// (so Ctrl K then Enter goes back), then rooms that name you, then rooms with unread messages,
	// then rooms you visited lately. Typing matches the letters in order, the start of a word first;
	// "@" limits it to people, "#" to rooms. A person opens or starts the direct message (adults
	// only: the list is the same one "New message" uses, and the hub checks every pick again).
	// Arrow keys move, Enter opens, Esc closes. Focus stays in the field; the list is a listbox
	// driven by aria-activedescendant. Matching and order live in #lib/chat-jump.ts.
	import { goto } from '$app/navigation';
	import {
		MENTIONS_HREF,
		groupRooms,
		roomHref,
		roomSem,
		type DmItem,
		type RoomItem
	} from '#lib/chat-ui.js';
	import { rankJump, previousVisit, type JumpOption } from '#lib/chat-jump.js';
	import { muted } from '#lib/chat-prefs.js';
	import { startDm } from '#lib/chat-dm.js';
	import Icon from '../Icon.svelte';
	import IconTile from '../ui/IconTile.svelte';
	import Field from '../ui/Field.svelte';
	import Sheet from '../ui/Sheet.svelte';
	import ChatAvatar from './ChatAvatar.svelte';

	let {
		open = $bindable(false),
		rooms,
		directs = null,
		visited = [],
		current = null
	}: {
		open?: boolean;
		rooms: RoomItem[];
		/** Direct messages (adults only); null: no direct messages, so no people either. */
		directs?: DmItem[] | null;
		/** The rooms this tab has been in, newest first. */
		visited?: string[];
		/** The room on screen. */
		current?: string | null;
	} = $props();

	const uid = $props.id();
	let q = $state('');
	let active = $state(0);
	let problem = $state('');

	// People for "@": fetched once the switcher opens, from the same door "New message" uses.
	let people = $state<{ pid: string; name: string; chip: string }[]>([]);
	let fetched = 0;
	async function loadPeople() {
		if (directs === null || Date.now() - fetched < 60_000) return;
		fetched = Date.now();
		try {
			const res = await fetch('/my/chat/dm/people');
			if (res.ok) people = ((await res.json()) as { people: typeof people }).people;
		} catch {
			fetched = 0;
		}
	}

	const asOption = (r: RoomItem, group: string): JumpOption => ({
		key: r.id,
		kind: 'room',
		label: r.label,
		group,
		unread: r.unread,
		mentions: r.mentions ?? 0,
		muted: muted(r.muteUntil),
		lastAt: r.lastAt,
		sem: roomSem(r),
		href: roomHref(r.id)
	});

	const all = $derived.by<JumpOption[]>(() => {
		const { groups, other, ask } = groupRooms(rooms);
		const out: JumpOption[] = [
			{
				key: 'mentions',
				kind: 'page',
				label: 'Mentions and replies',
				group: '',
				href: MENTIONS_HREF,
				unread: 0,
				mentions: 0,
				sem: 'chat-mentions'
			}
		];
		if (ask) out.push(asOption(ask, ''));
		for (const g of groups) for (const r of g.rooms) out.push(asOption(r, g.label));
		for (const r of other) out.push(asOption(r, 'Other teams'));
		const have = new Set<string>();
		for (const d of directs ?? []) {
			if (d.hidden && d.id !== current) continue;
			const one = !d.group ? d.people[0] : null;
			if (one) have.add(one.pid);
			out.push({
				key: d.id,
				kind: 'dm',
				label: d.label,
				group: d.group ? 'Group message' : 'Direct message',
				...(one ? { pid: one.pid } : {}),
				unread: d.unread,
				mentions: 0,
				muted: muted(d.muteUntil),
				lastAt: d.lastAt,
				sem: 'chat-room-dm',
				href: roomHref(d.id)
			});
		}
		// Someone with no conversation yet: picking them starts one (a person already in a
		// one-to-one is reached by that conversation's own row).
		for (const p of people)
			if (!have.has(p.pid))
				out.push({
					key: `person:${p.pid}`,
					kind: 'person',
					label: p.name,
					group: p.chip || 'Start a message',
					pid: p.pid,
					unread: 0,
					mentions: 0,
					sem: 'chat-room-dm'
				});
		return out;
	});
	const shown = $derived(
		rankJump(all, q, { previous: previousVisit(visited, current), visited, current })
	);

	$effect(() => {
		if (open) {
			q = '';
			active = 0;
			problem = '';
			void loadPeople();
			// Sheet opens after this effect; focus the field once it is in the top layer.
			setTimeout(() => document.getElementById(`${uid}-q`)?.focus(), 50); // raw-ok: waits for the dialog to open, not a style
		}
	});
	$effect(() => {
		void q;
		active = 0;
	});

	async function choose(o: JumpOption | undefined) {
		if (!o) return;
		if (o.kind === 'person' && o.pid) {
			problem = '';
			const why = await startDm([o.pid]);
			if (why) problem = why;
			else open = false;
			return;
		}
		if (!o.href) return;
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
			void choose(shown[active]?.option);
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
			label="Find a room or person"
			type="search"
			hideLabel
			bind:value={q}
			placeholder="Find a room or person"
			role="combobox"
			aria-expanded="true"
			aria-controls="{uid}-l"
			aria-activedescendant={shown.length ? `${uid}-o${active}` : undefined}
			autocomplete="off"
		/>
		{#if shown.length}
			<ul class="list" id="{uid}-l" role="listbox" aria-label="Rooms and people">
				{#each shown as r, i (r.option.key)}
					{@const o = r.option}
					<li
						id="{uid}-o{i}"
						role="option"
						aria-selected={i === active}
						class="opt"
						class:on={i === active}
						class:quiet={o.muted}
						onpointerdown={(e) => {
							e.preventDefault();
							void choose(o);
						}}
					>
						{#if o.pid}
							<ChatAvatar name={o.label} pid={o.pid} size="sm" />
						{:else}
							<IconTile sem={o.sem} size="sm" />
						{/if}
						<span class="label">{o.label}</span>
						{#if r.previous}
							<span class="group">Back to this one</span>
						{:else if o.group}
							<span class="group">{o.group}</span>
						{/if}
						{#if o.mentions}
							<span class="pill ment">
								<span aria-hidden="true">@</span>{o.mentions}<span class="visually-hidden">
									{o.mentions === 1 ? ' mention' : ' mentions'}
								</span>
							</span>
						{:else if o.unread && !o.muted}
							<span class="pill">{o.unread}<span class="visually-hidden"> unread</span></span>
						{/if}
						<span class="enter" class:show={i === active} aria-hidden="true">
							<Icon name="arrow-right" size={14} />
						</span>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="none">
				{q.trim().startsWith('@')
					? 'Nobody by that name.'
					: q.trim().startsWith('#')
						? 'No room has that name.'
						: 'Nothing matches that.'}
			</p>
		{/if}
		{#if problem}<p class="problem" role="alert">{problem}</p>{/if}
	</div>
	{#snippet footer()}
		<p class="hint">
			<kbd>↑</kbd><kbd>↓</kbd> to move · <kbd>Enter</kbd> to open · <kbd>@</kbd> people ·
			<kbd>#</kbd> rooms · <kbd>Esc</kbd> to close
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
	.opt.quiet .label {
		color: var(--ink2);
	}
	.problem {
		margin: 0;
		color: var(--ink);
		font-size: var(--t-sm);
	}
	.pill.ment {
		display: inline-flex;
		align-items: center;
		background: var(--btn);
		color: var(--btnink);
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
