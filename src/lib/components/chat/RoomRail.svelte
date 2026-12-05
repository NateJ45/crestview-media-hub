<script lang="ts">
	// The Chat place's room list, laid out as a channel list: "Browse rooms" (the quick switcher),
	// "Mentions and replies" and "Ask the leaders" pinned at the top, a slot for direct messages
	// (a later step), then collapsible categories (This Sunday, each team, Leaders, Everyone, and a
	// closed "Other teams" for rooms a leader may read without being on that team). A row is a glyph
	// (# for a room, a lock for leaders only, a calendar for a Sunday crew), the name, and a neutral
	// count when unread (never red, never the only signal: the name goes bold with a small notch and
	// the words are read out). A collapsed category still shows its open and unread rooms.
	// A + on a category heading opens "Create a room", only where this person may make one (the
	// server's `mayCreate`; `createRoom` re-checks). The person's own panel sits at the foot.
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import {
		ASK_HREF,
		MENTIONS_HREF,
		SAVED_HREF,
		groupRooms,
		roomHref,
		type RoomItem
	} from '#lib/chat-ui.js';
	import type { TeamId } from '#lib/teams.js';
	import { expand } from '#lib/motion.js';
	import { dayDate, withAmPm } from '#lib/team.js';
	import Icon from '../Icon.svelte';
	import IconButton from '../ui/IconButton.svelte';
	import ChatAvatar from './ChatAvatar.svelte';
	import CreateChannel from './CreateChannel.svelte';
	import VoiceBar from './VoiceBar.svelte';
	import VoicePeople from './VoicePeople.svelte';
	import UserPanel from './UserPanel.svelte';
	import DmStart from './DmStart.svelte';
	import { presence } from '#lib/chat-presence.svelte.js';
	import type { DmItem } from '#lib/chat-ui.js';
	import { goto, invalidate } from '$app/navigation';
	import { markRoom, saveRoomPlace, saveRoomPref } from '#lib/chat-me.js';
	import ConfirmSheet from '../ui/ConfirmSheet.svelte';
	import { LEVELS, LEVEL_WORDS, type Level } from '#lib/chat-prefs.js';
	import { toast } from '#lib/toast.svelte.js';
	import { contextMenu, linkMenu } from '../ui/context-menu.svelte.js';

	type Place = TeamId | 'everyone';

	let {
		rooms,
		mayCreate,
		mayAsk = false,
		onjump,
		dms,
		directs = null,
		area = null
	}: {
		rooms: RoomItem[];
		mayCreate: Place[];
		/** Not a leader: show "Ask the leaders" (step 5). Leaders get the "Asks" group instead. */
		mayAsk?: boolean;
		onjump: () => void;
		/** Another section (voice, later) draws here, between the pinned rows and the categories. */
		dms?: Snippet;
		/** Direct messages (chatDirect), newest first; null when this person has none at all. */
		directs?: DmItem[] | null;
		/** A phone's chosen place in the places strip: below 1024px only that area's rows show
		 *  ('you' is Mentions, Ask the leaders and the tools). Wider, everything shows. */
		area?: string | null;
	} = $props();
	const off = (key: string) => area !== null && key !== area;

	const dmPath = '/my/chat/dm';
	let startOpen = $state(false);

	const grouped = $derived(groupRooms(rooms));
	// A hidden conversation stays off the list until someone writes in it (or it is the open one).
	const listed = $derived((directs ?? []).filter((d) => !d.hidden || current(d.id)));
	const manage = $derived(mayCreate.length > 0 || can(page.data.myRoles, 'chat.moderate'));
	const path = $derived(page.url.pathname);
	const current = (id: string) => page.params.room === id;

	// Categories start open; "Other teams" starts shut. Kept for this visit only.
	let shut = $state<Record<string, boolean>>({ other: true });
	const toggle = (k: string) => (shut = { ...shut, [k]: !shut[k] });
	const visible = (k: string, list: RoomItem[]) =>
		shut[k] ? list.filter((r) => r.unread > 0 || current(r.id)) : list;
	const unreadIn = (list: RoomItem[]) => list.reduce((n, r) => n + r.unread, 0);

	// Where a category's + makes a room: its own team, or Everyone.
	const placeOf = (key: string): Place | null =>
		(mayCreate as string[]).includes(key) ? (key as Place) : null;
	let createOpen = $state(false);
	let createPlace = $state<Place | ''>('');
	function create(p: Place) {
		createPlace = p;
		createOpen = true;
	}

	// Right-click on a room or a person (DESIGN.md "Context menus"): open it, open it in a new
	// tab, copy its link, and for a room this person is not in right now, mute it (the same
	// `saveRoomPref` as the bell in the room, which is also where it is turned back on).
	function mute(id: string, label: string, choice: '8h' | 'forever') {
		const words = choice === '8h' ? 'for 8 hours' : 'until you turn it back on';
		void saveRoomPref(id, { mute: choice }).then((ok) =>
			toast.show(
				ok
					? { message: `${label} is muted ${words}. Its bell turns it back on.`, tone: 'ok' }
					: { message: 'That could not be saved. Please try again.', tone: 'error' }
			)
		);
	}
	// What this room tells you about: the four levels of the room's own bell, by the same save.
	function notify(id: string, label: string, level: Level) {
		const words = LEVEL_WORDS[level].toLowerCase();
		void saveRoomPref(id, { level }).then((ok) =>
			toast.show(
				ok
					? { message: `${label} now tells you about: ${words}.`, tone: 'ok' }
					: { message: 'That could not be saved. Please try again.', tone: 'error' }
			)
		);
	}
	// The rail's own choices, kept per person on the server (never this browser): mark one room
	// read or unread, pin it to the top, and for a direct message hide it until someone writes in
	// it or leave it (the same confirm and the same action as the room's header menu).
	const NOT_SAVED = {
		message: 'That could not be saved. Please try again.',
		tone: 'error'
	} as const;
	async function place(id: string, change: { pin?: boolean; hide?: boolean }, words: string) {
		if (!(await saveRoomPlace(id, change))) return toast.show(NOT_SAVED);
		await invalidate('chat:rooms');
		toast.show({
			message: words,
			tone: 'ok',
			undo: async () => {
				const back = change.pin !== undefined ? { pin: !change.pin } : { hide: !change.hide };
				if (!(await saveRoomPlace(id, back))) throw new Error(NOT_SAVED.message);
				await invalidate('chat:rooms');
			}
		});
	}
	async function mark(id: string, read: boolean) {
		if (!(await markRoom(id, read)))
			return toast.show({ message: 'There is nothing new in it to mark.', tone: 'info' });
		await invalidate('chat:rooms');
	}
	let leaving = $state<{ id: string; label: string } | null>(null);
	let leaveOpen = $state(false);
	async function leave() {
		const id = leaving?.id;
		if (!id) return;
		const res = await fetch(`/my/chat/r/${encodeURIComponent(id)}?/leave`, {
			method: 'POST',
			body: new FormData(),
			headers: { 'x-sveltekit-action': 'true' }
		}).catch(() => null);
		leaveOpen = false;
		if (!res?.ok) return toast.show(NOT_SAVED);
		await invalidate('chat:rooms');
		if (current(id)) await goto(dmPath);
	}
	type Row = { id: string; unread: number; pinned?: boolean };
	const roomMenu = (r: Row, label: string, dm = false) =>
		linkMenu(
			label,
			roomHref(r.id),
			[
				r.unread > 0 && {
					label: 'Mark as read',
					icon: 'check' as const,
					onselect: () => void mark(r.id, true)
				},
				r.unread === 0 &&
					!current(r.id) && {
						label: 'Mark unread',
						icon: 'eye-off' as const,
						onselect: () => void mark(r.id, false)
					},
				{
					label: r.pinned ? 'Unpin' : 'Pin to top',
					icon: 'pushpin' as const,
					onselect: () =>
						void place(
							r.id,
							{ pin: !r.pinned },
							r.pinned ? `${label} is back in its usual place.` : `${label} is pinned to the top.`
						)
				}
			],
			...roomNotify(r.id, label),
			dm && [
				{
					label: 'Hide conversation',
					icon: 'eye-off' as const,
					onselect: () =>
						void place(r.id, { hide: true }, 'Hidden. It comes back when someone writes in it.')
				},
				{
					label: 'Leave conversation',
					danger: true,
					onselect: () => {
						leaving = { id: r.id, label };
						leaveOpen = true;
					}
				}
			]
		);
	const roomNotify = (id: string, label: string) => [
		!current(id) &&
			LEVELS.map((l) => ({
				label: `Tell me about: ${LEVEL_WORDS[l].toLowerCase()}`,
				icon: 'bell' as const,
				onselect: () => notify(id, label, l)
			})),
		!current(id) && [
			{ label: 'Mute for 8 hours', icon: 'bell' as const, onselect: () => mute(id, label, '8h') },
			{
				label: 'Mute until I turn it back on',
				icon: 'bell' as const,
				onselect: () => mute(id, label, 'forever')
			}
		]
	];

	// "9:30 am · Sun, Dec 6", and "Read only" once its pack down is over.
	const crewWhen = (s: NonNullable<RoomItem['sunday']>) =>
		[s.time ? withAmPm(s.time) : null, dayDate(s.date), s.phase === 'over' ? 'Read only' : null]
			.filter(Boolean)
			.join(' · ');
	const glyph = (r: RoomItem) =>
		r.kind === 'sunday' || r.kind === 'thread'
			? 'calendar'
			: r.kind === 'leaders' || r.kind === 'ask' || r.kind === 'first' || r.id === 'hub:prayer'
				? 'lock'
				: 'hash';
</script>

{#snippet count(n: number)}
	<span class="count">{n}<span class="visually-hidden"> unread</span></span>
{/snippet}

{#snippet row(r: RoomItem)}
	<a
		class="item"
		class:unread={r.unread > 0}
		href={roomHref(r.id)}
		aria-current={current(r.id) ? 'page' : undefined}
		use:contextMenu={() => roomMenu(r, r.sunday?.service ?? r.ask?.who ?? r.label)}
	>
		<span class="glyph" aria-hidden="true"><Icon name={glyph(r)} size={18} /></span>
		{#if r.sunday}
			<span class="name two">
				<span class="svc">{r.sunday.service}</span>
				<span class="when">{crewWhen(r.sunday)}</span>
			</span>
		{:else if r.ask}
			<span class="name">{r.ask.who}</span>
			{#if r.ask.waiting}
				<span class="wait">Waiting<span class="visually-hidden"> for a leader's reply</span></span>
			{/if}
		{:else}
			<span class="name">{r.label}</span>
		{/if}
		{#if r.unread > 0}{@render count(r.unread)}{/if}
	</a>
	{#if page.data.voice}<VoicePeople room={r.id} />{/if}
{/snippet}

{#snippet category(key: string, label: string, list: RoomItem[], note?: string)}
	{@const p = placeOf(key)}
	{@const shown = visible(key, list)}
	<section
		class="group"
		class:ph-off={off(key)}
		data-tour={key === 'asks' ? 'chat-asks' : undefined}
	>
		<div class="cat">
			<button
				type="button"
				class="disc"
				aria-expanded={!shut[key]}
				aria-controls={shown.length ? `rg-${key}` : undefined}
				onclick={() => toggle(key)}
			>
				<span class="chev" class:open={!shut[key]}><Icon name="chevron" size={12} /></span>
				<span class="dl">{label}</span>
				{#if shut[key] && unreadIn(list) > shown.reduce((n, r) => n + r.unread, 0)}
					{@render count(unreadIn(list))}
				{/if}
			</button>
			{#if p}
				<span class="add">
					<IconButton icon="plus" label="Create a room in {label}" onclick={() => create(p)} />
				</span>
			{/if}
		</div>
		{#if !shut[key] && note}<p class="quiet">{note}</p>{/if}
		{#if shown.length}
			<ul id="rg-{key}" transition:expand>
				{#each shown as r (r.id)}
					<li>{@render row(r)}</li>
				{/each}
			</ul>
		{/if}
	</section>
{/snippet}

<nav class="rail" aria-label="Chat rooms" data-tour="chat-rail">
	<div class="scroll">
		<div class="top" class:ph-off={area !== null}>
			<h1 class="title">Chat</h1>
			<button type="button" class="jump" onclick={onjump}>
				<Icon name="search" size={16} />
				<span class="jw">Browse rooms</span>
				<kbd class="kbd-only">Ctrl K</kbd>
			</button>
		</div>

		<ul class="fixed" class:ph-off={off('you')}>
			<li>
				<a
					class="item"
					href={MENTIONS_HREF}
					aria-current={path === MENTIONS_HREF ? 'page' : undefined}
					use:contextMenu={() => linkMenu('Mentions and replies', MENTIONS_HREF)}
				>
					<span class="glyph" aria-hidden="true"><Icon name="bell" size={18} /></span>
					<span class="name">Mentions and replies</span>
				</a>
			</li>
			<li>
				<a
					class="item"
					href={SAVED_HREF}
					aria-current={path === SAVED_HREF ? 'page' : undefined}
					use:contextMenu={() => linkMenu('Saved messages', SAVED_HREF)}
				>
					<span class="glyph" aria-hidden="true"><Icon name="star" size={18} /></span>
					<span class="name">Saved messages</span>
				</a>
			</li>
			{#if mayAsk}
				<li>
					<a
						class="item"
						class:unread={(grouped.ask?.unread ?? 0) > 0}
						href={grouped.ask ? roomHref(grouped.ask.id) : ASK_HREF}
						aria-current={(grouped.ask && current(grouped.ask.id)) || path === ASK_HREF
							? 'page'
							: undefined}
						data-tour="chat-ask"
					>
						<span class="glyph" aria-hidden="true"><Icon name="shield" size={18} /></span>
						<span class="name two">
							<span class="svc">Ask the leaders</span>
							<span class="when">Only the leaders can read it</span>
						</span>
						{#if (grouped.ask?.unread ?? 0) > 0}{@render count(grouped.ask?.unread ?? 0)}{/if}
					</a>
				</li>
			{/if}
		</ul>

		{@render dms?.()}

		{#if directs}
			<section class="group" class:ph-off={area !== null} aria-labelledby="rg-dm-h">
				<div class="cat">
					<button
						type="button"
						class="disc"
						aria-expanded={!shut.dm}
						aria-controls="rg-dm"
						onclick={() => toggle('dm')}
					>
						<span class="chev" class:open={!shut.dm}><Icon name="chevron" size={12} /></span>
						<span class="dl" id="rg-dm-h">Direct messages</span>
					</button>
					<span class="add">
						<IconButton icon="plus" label="New message" onclick={() => (startOpen = true)} />
					</span>
				</div>
				<ul id="rg-dm">
					<li>
						<a
							class="item"
							href={dmPath}
							aria-current={path === dmPath ? 'page' : undefined}
							use:contextMenu={() => linkMenu('All conversations', dmPath)}
						>
							<span class="glyph" aria-hidden="true"><Icon name="chat" size={18} /></span>
							<span class="name">All conversations</span>
						</a>
					</li>
					{#each shut.dm ? listed.filter((d) => d.unread > 0 || current(d.id)) : listed as d (d.id)}
						{@const one = !d.group ? d.people[0] : null}
						<li transition:expand>
							<a
								class="item dm"
								class:unread={d.unread > 0}
								href={roomHref(d.id)}
								aria-current={current(d.id) ? 'page' : undefined}
								use:contextMenu={() => roomMenu(d, d.label, true)}
							>
								{#if one}
									<ChatAvatar
										name={one.first}
										pid={one.pid}
										size="sm"
										presence={presence.of(one.pid)}
									/>
								{:else}
									<span class="glyph grp" aria-hidden="true"><Icon name="team" size={18} /></span>
								{/if}
								<span class="name two">
									<span class="svc">{d.label}</span>
									{#if d.group}<span class="when">{d.people.length + 1} people</span>{/if}
								</span>
								{#if d.unread > 0}{@render count(d.unread)}{/if}
							</a>
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		{#each grouped.groups as g (g.key)}
			{@render category(g.key, g.label, g.rooms)}
		{/each}
		<!-- Everyone has no rooms yet, but this person may start one: an empty heading with its +. -->
		{#if placeOf('everyone') && !grouped.groups.some((g) => g.key === 'everyone')}
			{@render category('everyone', 'Everyone', [])}
		{/if}
		{#if grouped.other.length}
			{@render category('other', 'Other teams', grouped.other, 'Leaders can read these.')}
		{/if}

		{#if manage || can(page.data.myRoles, 'chat.oversee')}
			<ul class="tail" class:ph-off={off('you')}>
				{#if manage}
					<li>
						<a
							class="item"
							href="/my/chat/settings/rooms"
							aria-current={path.startsWith('/my/chat/settings') ? 'page' : undefined}
						>
							<span class="glyph" aria-hidden="true"><Icon name="sliders" size={18} /></span>
							<span class="name">Rooms and shelf</span>
						</a>
					</li>
				{/if}
				{#if can(page.data.myRoles, 'chat.oversee')}
					<li>
						<a class="item" href="/admin/chat">
							<span class="glyph" aria-hidden="true"><Icon name="shield" size={18} /></span>
							<span class="name">Chat oversight</span>
						</a>
					</li>
				{/if}
			</ul>
		{/if}
	</div>

	{#if page.data.voice}<VoiceBar />{/if}
	<UserPanel />
</nav>

<CreateChannel bind:open={createOpen} bind:place={createPlace} {mayCreate} />
{#if directs}<DmStart bind:open={startOpen} />{/if}
<ConfirmSheet
	bind:open={leaveOpen}
	title="Leave this conversation?"
	confirmLabel="Leave conversation"
	onconfirm={leave}
>
	<p>It leaves your list. The messages stay for the others. Start it again any time.</p>
</ConfirmSheet>

<style>
	.rail {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-height: 0;
	}
	.scroll {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: var(--s-1);
		min-height: 0;
		padding: var(--s-3) var(--s-2);
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	.top {
		display: grid;
		gap: var(--s-2);
		padding: 0 0 var(--s-1);
	}
	/* "Chat" heads the list on a phone, where the list is its own screen. */
	.title {
		margin: 0;
		padding-inline: var(--s-2);
		font-size: var(--t-xl);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-tight);
		line-height: var(--lh-head);
	}
	.jump {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--input-h);
		padding: 0 var(--s-2);
		border: 0;
		border-radius: var(--r-sm);
		background: var(--sf2);
		color: var(--ink2);
		font: inherit;
		font-size: var(--t-sm);
		text-align: start;
		cursor: pointer;
		transition:
			background var(--dur-1) var(--ease-out),
			color var(--dur-1) var(--ease-out);
	}
	.jump:hover {
		color: var(--ink);
		box-shadow: var(--ring);
	}
	.jw {
		flex: 1;
	}
	kbd {
		padding: 0 var(--s-1h);
		border-radius: var(--r-xs);
		background: var(--card);
		box-shadow: var(--ring);
		color: var(--ink2);
		font: inherit;
		font-size: var(--t-xs);
		line-height: var(--lh-body);
	}
	ul {
		display: grid;
		gap: var(--s-h);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.fixed {
		padding-bottom: var(--s-2);
		border-bottom: 1px solid var(--ln); /* raw-ok: a hairline under the pinned rows */
	}
	.group {
		display: grid;
		gap: var(--s-h);
		margin-top: var(--s-2);
	}
	/* A category heading: chevron and small caps words, the + at the end. */
	.cat {
		display: flex;
		align-items: center;
		gap: var(--s-1);
	}
	.disc {
		flex: 1;
		display: flex;
		align-items: center;
		gap: var(--s-1);
		min-width: 0;
		min-height: var(--s-8);
		padding: 0 var(--s-1);
		border: 0;
		border-radius: var(--r-xs);
		background: transparent;
		color: var(--ink2);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
		text-align: start;
		cursor: pointer;
	}
	.disc:hover {
		color: var(--ink);
	}
	.dl {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.chev {
		display: inline-grid;
		transition: transform var(--dur-1) var(--ease-out);
	}
	.chev.open {
		transform: rotate(90deg);
	}
	.add {
		display: inline-grid;
		color: var(--ink2);
	}
	/* A room row: glyph, name, count. Quiet ink until it has something new or is open. */
	.item {
		position: relative;
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--s-10);
		padding: var(--s-1) var(--s-2);
		border-radius: var(--r-sm);
		color: var(--ink2);
		font-size: var(--t-base);
		font-weight: var(--w-medium);
		text-decoration: none;
		transition:
			background var(--dur-1) var(--ease-out),
			color var(--dur-1) var(--ease-out);
	}
	.item:hover {
		background: var(--sf2);
		color: var(--ink);
	}
	.item:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: -2px; /* raw-ok: the ring sits inside the row */
	}
	.item[aria-current='page'] {
		background: var(--accbg);
		color: var(--ink);
		font-weight: var(--w-semi);
	}
	.item.unread {
		color: var(--ink);
		font-weight: var(--w-bold);
	}
	/* Unread: a small notch on the rail's edge, beside the bold name. */
	.item.unread::before {
		content: '';
		position: absolute;
		inset-inline-start: calc(var(--s-2) * -1);
		top: 50%;
		width: var(--s-1);
		height: var(--s-2);
		border-radius: 0 var(--r-pill) var(--r-pill) 0;
		background: var(--ink);
		transform: translateY(-50%);
	}
	.glyph {
		flex: none;
		display: inline-grid;
		place-items: center;
		width: var(--s-5);
		color: var(--ink2);
	}
	.item[aria-current='page'] .glyph,
	.item.unread .glyph {
		color: var(--ink);
	}
	.name {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.name.two {
		display: grid;
		white-space: normal;
	}
	/* A direct message row: the person's face (32px) or a group glyph, a little tighter. */
	.item.dm {
		padding-block: var(--s-h);
	}
	.glyph.grp {
		width: var(--s-8);
		height: var(--s-8);
		border-radius: var(--r-pill);
		background: var(--sf2);
	}
	.svc,
	.when {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.when {
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-regular);
	}
	.wait {
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
	.count {
		flex: none;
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
		letter-spacing: normal;
		text-transform: none;
	}
	.quiet {
		margin: 0;
		padding: 0 var(--s-2);
		color: var(--ink2);
		font-size: var(--t-xs);
	}
	.tail {
		margin-top: auto;
		padding-top: var(--s-3);
	}
	@media (pointer: coarse) {
		.item,
		.disc,
		.jump {
			min-height: var(--tap);
		}
	}
	/* A phone: the list is the whole screen, so rows grow and the heading shows. */
	@media (max-width: 1023.98px) {
		.scroll {
			padding: var(--s-4) var(--s-3);
		}
		.item {
			min-height: var(--row-phone);
			font-size: var(--t-base);
		}
		.item.unread::before {
			inset-inline-start: calc(var(--s-3) * -1);
		}
		/* The places strip chose one area: the other rows wait behind their tiles. */
		.ph-off {
			display: none;
		}
	}
	@media (min-width: 1024px) {
		.title {
			display: none;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.chev,
		.item,
		.jump {
			transition: none;
		}
	}
</style>
