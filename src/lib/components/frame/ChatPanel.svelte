<script lang="ts">
	// The Chat side panel (DESIGN.md "The right rail"): the person's conversations, unread first, and
	// the one they pick, read and answered here beside the page. The list is /my/panel/chat; a
	// conversation is the chat page's own room (`ChatRoom`, embedded, as in the live run) with its
	// details from the same JSON door, which checks who may read it.
	import { onMount, type Component } from 'svelte';
	import { Button, EmptyState } from '../ui/index.js';
	import Icon from '../Icon.svelte';
	import { roomApi } from '#lib/chat-instant.js';
	import { badgeCount } from '#lib/top-rail.js';
	import type { PanelRoom } from '#lib/chat-ui.js';

	let { room = $bindable(null) }: { room?: PanelRoom | null } = $props();

	type Info = { room: { id: string } };
	let rooms = $state<PanelRoom[] | null>(null);
	let failed = $state(false);
	let info = $state.raw<Info | null>(null);
	let Room = $state.raw<Component<{ room: never; embedded: boolean }> | null>(null);

	async function load() {
		failed = false;
		try {
			const res = await fetch('/my/panel/chat', { headers: { accept: 'application/json' } });
			if (!res.ok) throw new Error(String(res.status));
			rooms = ((await res.json()) as { rooms: PanelRoom[] }).rooms;
		} catch {
			failed = true;
		}
	}
	onMount(load);

	async function openRoom(r: PanelRoom) {
		room = r;
		info = null;
		failed = false;
		try {
			const [res, mod] = await Promise.all([
				fetch(roomApi(r.id), { headers: { accept: 'application/json' } }),
				import('../chat/ChatRoom.svelte')
			]);
			if (!res.ok) throw new Error(String(res.status));
			const d = (await res.json()) as { info?: Info };
			// They may have gone back, or on to another, while it was on its way.
			if (room?.id !== r.id) return;
			if (!d.info) throw new Error('no room');
			Room = mod.default as never;
			info = d.info;
		} catch {
			if (room?.id === r.id) failed = true;
		}
	}
	function back() {
		room = null;
		info = null;
		void load();
	}
</script>

{#if room}
	<div class="back">
		<Button variant="quiet" size="sm" icon="arrow-left" onclick={back}>All conversations</Button>
	</div>
	{#if failed}
		<p class="quiet" role="status">This conversation did not load. Check your connection.</p>
		<div><Button variant="secondary" onclick={() => openRoom(room!)}>Try again</Button></div>
	{:else if info && Room}
		<div class="room" data-hold-moments>
			{#key info.room.id}<Room room={info.room as never} embedded />{/key}
		</div>
	{:else}
		<p class="quiet" role="status">Opening {room.label}.</p>
	{/if}
{:else if failed}
	<p class="quiet" role="status">Chat did not load. Check your connection.</p>
	<div><Button variant="secondary" onclick={load}>Try again</Button></div>
{:else if !rooms}
	<p class="quiet" role="status">Loading your conversations.</p>
{:else if !rooms.length}
	<EmptyState title="No conversations yet" icon="chat" compact>
		Your team's rooms and messages show here.
	</EmptyState>
{:else}
	<ul>
		{#each rooms as r (r.id)}
			<li>
				<button type="button" class="row" class:unread={r.unread > 0} onclick={() => openRoom(r)}>
					<span class="ic" aria-hidden="true">
						<Icon name={r.dm ? 'user' : 'chat'} size={18} />
					</span>
					<span class="name">{r.label}</span>
					{#if r.unread > 0}
						<span class="count">
							{badgeCount(r.unread)}<span class="visually-hidden"> unread</span>
						</span>
					{/if}
				</button>
			</li>
		{/each}
	</ul>
{/if}

<style>
	ul {
		list-style: none;
		margin: 0 calc(-1 * var(--s-3));
		padding: 0;
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		width: 100%;
		min-height: var(--row-list);
		padding: var(--s-2) var(--s-3);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink);
		font: inherit;
		text-align: start;
		cursor: pointer;
		transition: background-color var(--dur-1) var(--press);
	}
	.row:hover {
		background: var(--sf2);
	}
	.row:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	.ic {
		flex: none;
		display: inline-flex;
		color: var(--ink3);
	}
	.name {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.unread .name {
		font-weight: var(--w-bold);
	}
	.count {
		flex: none;
		min-width: var(--s-5);
		padding: 0 var(--s-1h);
		border-radius: var(--r-pill);
		background: var(--btn);
		color: var(--btnink);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		line-height: var(--s-5);
		text-align: center;
	}
	/* The words of the quiet button sit on the panel's own edge. */
	.back {
		margin-left: calc(-1 * var(--s-3));
	}
	.room {
		flex: 1;
		display: flex;
		flex-direction: column;
		min-height: 0;
	}
	.quiet {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
</style>
