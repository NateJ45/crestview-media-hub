<script lang="ts">
	// The Chat place's room list, laid out as a channel list: "Browse rooms" (the quick switcher),
	// "Mentions and replies" and "Ask the leaders" pinned at the top, a slot for direct messages
	// (a later step), then collapsible categories (Everyone, then each team with its locked Leaders
	// room inside it, and a closed "Other teams" for rooms read only by oversight). A row is a glyph
	// (# for a room, a lock for leaders only, a calendar for a Sunday crew), the name, and a neutral
	// mark when unread (never red, never the only signal: the name goes bold with a
	// dot, and the words are read out). Chat parity, package 3 (2026-12-12): a name with an
	// @ count is separate from plain unread; a pencil marks a room with a draft; a muted room reads
	// quieter with a struck bell; folded categories are the person's own in D1 (nav_groups); "New
	// mentions" and "New unreads" pills appear at the top or bottom of the rail when such a room is
	// out of view; a direct message shows its last words and a hide button; and the whole list is
	// one Tab stop that arrow keys move through (chat-keys.ts). A collapsed category still shows
	// its open and unread rooms.
	// A + on a category heading opens "Create a room", only where this person may make one (the
	// server's `mayCreate`; `createRoom` re-checks). The person's own panel sits at the foot.
	import { serviceName } from '#lib/catalog.js';
	import { tick, type Snippet } from 'svelte';
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';
	import {
		ASK_HREF,
		MENTIONS_HREF,
		SAVED_HREF,
		THREADS_HREF,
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
	import RoomActions from './RoomActions.svelte';
	import { hasDraft, withMarks } from '#lib/chat-marks.svelte.js';
	import { rove } from '#lib/chat-keys.js';
	import { muted } from '#lib/chat-prefs.js';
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
		/** Shelved with the places strip (2026-12-06): the frame no longer passes it, so a phone
		 *  shows every row, as the wide rail does. With an area, below 1024px only its rows show. */
		area?: string | null;
	} = $props();
	const off = (key: string) => area !== null && key !== area;

	const dmPath = '/my/chat/dm';
	let startOpen = $state(false);

	const grouped = $derived(groupRooms(withMarks(rooms)));
	// A hidden conversation stays off the list until someone writes in it (or it is the open one).
	const listed = $derived(withMarks(directs ?? []).filter((d) => !d.hidden || current(d.id)));
	const manage = $derived(mayCreate.length > 0 || can(page.data.myRoles, 'chat.moderate'));
	const path = $derived(page.url.pathname);
	const threadsUnread = $derived(
		Number((page.data.chatRooms as { threadsUnread?: number } | undefined)?.threadsUnread ?? 0)
	);
	// Team news lives in Chat: the first row, to the news page this person reads.
	const news = $derived(
		(page.data.chatRooms as { news?: { href: string; unread: number } | null } | undefined)?.news ??
			null
	);
	const current = (id: string) => page.params.room === id;

	// Categories start open; "Other teams" starts shut. A fold is the person's own choice, kept in D1
	// (nav_groups, "chat:<key>"), never in this browser; `folded` is what they changed this visit.
	const stored = $derived((page.data as { navGroups?: Record<string, boolean> }).navGroups ?? {});
	let folded = $state<Record<string, boolean>>({});
	const isShut = (k: string) =>
		k in folded ? folded[k] : `chat:${k}` in stored ? !stored[`chat:${k}`] : k === 'other';
	function toggle(k: string) {
		const shutNow = !isShut(k);
		folded = { ...folded, [k]: shutNow };
		void fetch('/my/nav/group', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ group: `chat:${k}`, open: !shutNow })
		}).catch(() => {});
	}
	const visible = (k: string, list: RoomItem[]) =>
		isShut(k) ? list.filter((r) => (r.unread > 0 && !muted(r.muteUntil)) || current(r.id)) : list;
	const unreadIn = (list: RoomItem[]) =>
		list.reduce((n, r) => n + (muted(r.muteUntil) ? 0 : r.unread), 0);

	// Where a category's + makes a room: its own team, or Everyone.
	const placeOf = (key: string): Place | null =>
		(mayCreate as string[]).includes(key) ? (key as Place) : null;
	let createOpen = $state(false);
	let createPlace = $state<Place | ''>('');
	function create(p: Place) {
		createPlace = p;
		createOpen = true;
	}

	// Right-click or a long press on a room or a person (DESIGN.md "Context menus"): the one
	// conversation menu, shared with the Messages list (`RoomActions`).
	let acts = $state<RoomActions>();
	type Row = { id: string; unread: number; pinned?: boolean; muteUntil?: string };
	const roomMenu = (r: Row, label: string, dm = false) => acts?.menu(r, label, dm) ?? null;

	// "9:30 am · Sun, Dec 6", and "Read only" once its pack down is over.
	/** A direct message's second line: who is in a group, then its last words (this person's own view). */
	const dmLine = (d: DmItem) =>
		[
			d.group ? `${d.people.length + 1} people` : '',
			d.preview || (!d.group ? (d.people[0]?.status ?? '') : '')
		]
			.filter(Boolean)
			.join(' · ');
	// "New mentions" and "New unreads": a pill at the top or bottom of the list while a room that
	// names you (or has something new) is scrolled out of view; pressing it scrolls to the nearest.
	let scroller = $state<HTMLElement>();
	const none = { unread: false, mention: false };
	let above = $state({ ...none });
	let below = $state({ ...none });
	function measure() {
		const box = scroller;
		if (!box) return;
		const view = box.getBoundingClientRect();
		const up = { ...none };
		const down = { ...none };
		for (const el of box.querySelectorAll<HTMLElement>('[data-rail-unread], [data-rail-mention]')) {
			const r = el.getBoundingClientRect();
			if (!r.height) continue; // folded away: not on screen
			const side = r.bottom <= view.top + 4 ? up : r.top >= view.bottom - 4 ? down : null;
			if (!side) continue;
			side.unread = true;
			if (el.hasAttribute('data-rail-mention')) side.mention = true;
		}
		if (up.unread !== above.unread || up.mention !== above.mention) above = up;
		if (down.unread !== below.unread || down.mention !== below.mention) below = down;
	}
	function reach(edge: 'up' | 'down', kind: 'mention' | 'unread') {
		const box = scroller;
		if (!box) return;
		const view = box.getBoundingClientRect();
		const rows = [...box.querySelectorAll<HTMLElement>(`[data-rail-${kind}]`)].filter((el) => {
			const r = el.getBoundingClientRect();
			return r.height && (edge === 'up' ? r.bottom <= view.top + 4 : r.top >= view.bottom - 4);
		});
		const to = edge === 'up' ? rows.at(-1) : rows[0];
		const calm =
			typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
		to?.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
		to?.focus({ preventScroll: true });
	}
	$effect(() => {
		void grouped;
		void listed;
		void folded;
		void stored;
		void tick().then(measure);
	});
	$effect(() => {
		const box = scroller;
		if (!box || typeof ResizeObserver === 'undefined') return;
		const watch = new ResizeObserver(measure);
		watch.observe(box);
		return () => watch.disconnect();
	});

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

<!-- Plain unread: a dot beside the bold name (the number is for screen readers and the tooltip). -->
{#snippet fresh(n: number)}
	<span class="fresh" title="{n} unread">
		<span class="fdot" aria-hidden="true"></span><span class="visually-hidden">{n} unread</span>
	</span>
{/snippet}

<!-- Unread that names this person: its own accent count, apart from plain unread. -->
{#snippet ment(n: number)}
	<span class="ment">
		<span aria-hidden="true">@</span>{n}<span class="visually-hidden">
			{n === 1 ? 'mention' : 'mentions'}
		</span>
	</span>
{/snippet}

{#snippet marks(r: { id: string; draft?: boolean; muteUntil?: string })}
	{#if hasDraft(r) && !current(r.id)}
		<span class="mark" title="You have a draft here">
			<Icon name="edit" size={14} /><span class="visually-hidden">Draft</span>
		</span>
	{/if}
	{#if muted(r.muteUntil)}
		<span class="mark" title="Muted">
			<Icon name="bell-off" size={14} /><span class="visually-hidden">Muted</span>
		</span>
	{/if}
{/snippet}

{#snippet row(r: RoomItem)}
	{@const mut = muted(r.muteUntil)}
	{@const news = r.unread > 0 && !mut}
	{@const at = mut ? 0 : (r.mentions ?? 0)}
	<a
		class="item"
		class:unread={news}
		class:mut
		data-rail-unread={news ? '' : undefined}
		data-rail-mention={at > 0 ? '' : undefined}
		href={roomHref(r.id)}
		aria-current={current(r.id) ? 'page' : undefined}
		use:contextMenu={() => roomMenu(r, serviceName(r.sunday?.service ?? r.ask?.who ?? r.label))}
	>
		<span class="glyph" aria-hidden="true"><Icon name={glyph(r)} size={18} /></span>
		{#if r.sunday}
			<span class="name two">
				<span class="svc">{serviceName(r.sunday.service)}</span>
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
		{@render marks(r)}
		{#if at > 0}{@render ment(at)}{:else if news}{@render fresh(r.unread)}{/if}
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
				aria-expanded={!isShut(key)}
				aria-controls={shown.length ? `rg-${key}` : undefined}
				onclick={() => toggle(key)}
			>
				<span class="chev" class:open={!isShut(key)}><Icon name="chevron" size={12} /></span>
				<span class="dl">{label}</span>
				{#if isShut(key) && unreadIn(list) > shown.reduce((n, r) => n + (muted(r.muteUntil) ? 0 : r.unread), 0)}
					{@render count(unreadIn(list))}
				{/if}
			</button>
			{#if p}
				<span class="add">
					<IconButton icon="plus" label="Create a room in {label}" onclick={() => create(p)} />
				</span>
			{/if}
		</div>
		{#if !isShut(key) && note}<p class="quiet">{note}</p>{/if}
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
	<div class="body">
		<div
			class="scroll"
			bind:this={scroller}
			onscroll={measure}
			use:rove={{ items: '.jump, a.item, button.disc', extra: '.add button, .rowhide button' }}
		>
			<div class="top" class:ph-off={area !== null}>
				<h1 class="title">Chat</h1>
				<button type="button" class="jump" onclick={onjump}>
					<Icon name="search" size={16} />
					<span class="jw">Browse rooms</span>
					<kbd class="kbd-only">Ctrl K</kbd>
				</button>
			</div>

			<ul class="fixed" class:ph-off={off('you')}>
				{#if news}
					<li>
						<a
							class="item"
							class:unread={news.unread > 0}
							href={news.href}
							data-tour="chat-news"
							use:contextMenu={() => linkMenu('Team news', news.href)}
						>
							<span class="glyph" aria-hidden="true"><Icon name="mail" size={18} /></span>
							<span class="name">Team news</span>
							{#if news.unread > 0}{@render count(news.unread)}{/if}
						</a>
					</li>
				{/if}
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
						class:unread={threadsUnread > 0}
						href={THREADS_HREF}
						aria-current={path === THREADS_HREF ? 'page' : undefined}
						use:contextMenu={() => linkMenu('Threads', THREADS_HREF)}
					>
						<span class="glyph" aria-hidden="true"><Icon name="chat" size={18} /></span>
						<span class="name">Threads</span>
						{#if threadsUnread > 0}{@render count(threadsUnread)}{/if}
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
							aria-expanded={!isShut('dm')}
							aria-controls="rg-dm"
							onclick={() => toggle('dm')}
						>
							<span class="chev" class:open={!isShut('dm')}><Icon name="chevron" size={12} /></span>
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
						{#each isShut('dm') ? listed.filter((d) => (d.unread > 0 && !muted(d.muteUntil)) || current(d.id)) : listed as d (d.id)}
							{@const one = !d.group ? d.people[0] : null}
							{@const mut = muted(d.muteUntil)}
							{@const news = d.unread > 0 && !mut}
							{@const line = dmLine(d)}
							<li class="dmli" transition:expand>
								<a
									class="item dm"
									class:unread={news}
									class:mut
									data-rail-unread={news ? '' : undefined}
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
										<span class="faces" aria-hidden="true">
											{#each d.people.slice(0, 2) as p, i (p.pid)}
												<span class="face f{i}">
													<ChatAvatar name={p.first} pid={p.pid} size="xs" />
												</span>
											{:else}
												<span class="glyph grp"><Icon name="team" size={18} /></span>
											{/each}
										</span>
									{/if}
									<span class="name two">
										<span class="svc">{d.label}</span>
										{#if line}<span class="when">{line}</span>{/if}
									</span>
									{@render marks(d)}
									{#if news}{@render fresh(d.unread)}{/if}
								</a>
								<span class="rowhide">
									<IconButton
										icon="eye-off"
										label="Hide the conversation with {d.label}"
										onclick={() => acts?.hide(d.id)}
									/>
								</span>
							</li>
						{/each}
					</ul>
				</section>
			{/if}

			{#each grouped.groups as g (g.key)}
				{@render category(g.key, g.label, g.rooms)}
			{/each}
			<!-- No empty Everyone heading: with every Everyone room archived it is gone (Manage rooms makes one). -->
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
								<span class="name">Manage rooms</span>
							</a>
						</li>
					{/if}
					{#if can(page.data.myRoles, 'chat.oversee')}
						<li>
							<a class="item" href="/admin/feedback?show=chat">
								<span class="glyph" aria-hidden="true"><Icon name="shield" size={18} /></span>
								<span class="name">Chat oversight</span>
							</a>
						</li>
					{/if}
				</ul>
			{/if}
		</div>
		{#each ['up', 'down'] as edge (edge)}
			{@const p = edge === 'up' ? above : below}
			{#if p.unread}
				<button
					type="button"
					class="pill {edge}"
					class:ment={p.mention}
					onclick={() => reach(edge as 'up' | 'down', p.mention ? 'mention' : 'unread')}
					transition:expand
				>
					<Icon name={edge === 'up' ? 'arrow-up' : 'arrow-down'} size={14} />
					{p.mention ? 'New mentions' : 'New unreads'}
				</button>
			{/if}
		{/each}
	</div>

	{#if page.data.voice}<VoiceBar />{/if}
	<UserPanel />
</nav>

<CreateChannel bind:open={createOpen} bind:place={createPlace} {mayCreate} />
{#if directs}<DmStart bind:open={startOpen} />{/if}
<RoomActions bind:this={acts} />

<style>
	.rail {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-height: 0;
	}
	.body {
		position: relative;
		flex: 1;
		display: flex;
		flex-direction: column;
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
	/* One column that may shrink, so a long room name ends in an ellipsis and its count stays in. */
	ul {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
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
		grid-template-columns: minmax(0, 1fr);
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
		color: var(--ink3);
		font: inherit;
		font-size: var(--t-xs);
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
		font-weight: var(--w-regular);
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
	/* A muted room reads quieter (the lightest text the kit allows) with its struck bell. */
	.item.mut,
	.item.mut .glyph {
		color: var(--ink3);
	}
	.item.mut:hover,
	.item.mut[aria-current='page'] {
		color: var(--ink);
	}
	.mark {
		flex: none;
		display: inline-grid;
		color: var(--ink2);
	}
	.fresh {
		flex: none;
		display: inline-grid;
		place-items: center;
		width: var(--s-3);
		height: var(--s-3);
	}
	.fdot {
		width: var(--s-2);
		height: var(--s-2);
		border-radius: var(--r-pill);
		background: var(--ink);
	}
	/* Unread that names you: a count of its own, in the button colours (never red: red is status). */
	.ment {
		flex: none;
		display: inline-flex;
		align-items: center;
		min-width: var(--s-5);
		height: var(--s-5);
		padding: 0 var(--s-1h);
		border-radius: var(--r-pill);
		background: var(--btn);
		color: var(--btnink);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		font-variant-numeric: tabular-nums;
		line-height: var(--lh-none);
		letter-spacing: normal;
		text-transform: none;
	}
	.dmli {
		position: relative;
	}
	/* A direct message's hide button shows on hover and keyboard focus, and always under a finger. */
	.rowhide {
		position: absolute;
		inset-inline-end: var(--s-1);
		top: 50%;
		display: inline-grid;
		color: var(--ink2);
		opacity: 0;
		transform: translateY(-50%);
		transition: opacity var(--dur-1) var(--ease-out);
	}
	.dmli:hover .rowhide,
	.dmli:focus-within .rowhide {
		opacity: 1;
	}
	.dmli:hover .fresh,
	.dmli:hover .ment,
	.dmli:focus-within .fresh {
		visibility: hidden;
	}
	/* Two faces overlapped for a group, in the one 32px square a single face takes. */
	.faces {
		position: relative;
		flex: none;
		width: var(--s-8);
		height: var(--s-8);
	}
	.face {
		position: absolute;
		display: inline-grid;
		border-radius: var(--r-pill);
		box-shadow: 0 0 0 var(--ring-w-2) var(--page);
	}
	.face.f0 {
		inset-block-start: 0;
		inset-inline-start: 0;
	}
	.face.f1 {
		inset-block-end: 0;
		inset-inline-end: 0;
	}
	.faces .glyph.grp {
		width: var(--s-8);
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
	/* "New mentions" and "New unreads": a pill over the list's edge while one is out of view. */
	.pill {
		position: absolute;
		inset-inline: 0;
		z-index: var(--z-sticky);
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		width: max-content;
		margin-inline: auto;
		min-height: var(--s-8);
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-pill);
		background: var(--ink);
		color: var(--card);
		box-shadow: var(--shadow);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		cursor: pointer;
	}
	.pill.ment {
		background: var(--btn);
		color: var(--btnink);
	}
	.pill.up {
		top: var(--s-2);
	}
	.pill.down {
		bottom: var(--s-2);
	}
	.pill:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 2px; /* raw-ok: the ring clears the pill */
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
		.rowhide {
			opacity: 1;
		}
		.item.dm {
			padding-inline-end: var(--tap);
		}
		.dmli:hover .fresh,
		.dmli:hover .ment {
			visibility: visible;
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
		.jump,
		.rowhide {
			transition: none;
		}
	}
</style>
