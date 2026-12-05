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
	import { firstNameOf } from '#lib/chat.js';
	import { ASK_HREF, MENTIONS_HREF, groupRooms, roomHref, type RoomItem } from '#lib/chat-ui.js';
	import type { TeamId } from '#lib/teams.js';
	import { expand } from '#lib/motion.js';
	import { dayDate, withAmPm } from '#lib/team.js';
	import Icon from '../Icon.svelte';
	import IconButton from '../ui/IconButton.svelte';
	import ChatAvatar from './ChatAvatar.svelte';
	import CreateChannel from './CreateChannel.svelte';
	import VoiceBar from './VoiceBar.svelte';
	import VoicePeople from './VoicePeople.svelte';

	type Place = TeamId | 'everyone';

	let {
		rooms,
		mayCreate,
		mayAsk = false,
		onjump,
		dms
	}: {
		rooms: RoomItem[];
		mayCreate: Place[];
		/** Not a leader: show "Ask the leaders" (step 5). Leaders get the "Asks" group instead. */
		mayAsk?: boolean;
		onjump: () => void;
		/** Direct messages (a later step) draw here, between the pinned rows and the categories. */
		dms?: Snippet;
	} = $props();

	const grouped = $derived(groupRooms(rooms));
	const manage = $derived(mayCreate.length > 0 || can(page.data.myRoles, 'chat.moderate'));
	const path = $derived(page.url.pathname);
	const current = (id: string) => page.params.room === id;
	const me = $derived(
		typeof page.data.rota === 'string' && page.data.rota ? firstNameOf(page.data.rota) : ''
	);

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

	// "9:30 am · Sun, Dec 6", and "Read only" once its pack down is over.
	const crewWhen = (s: NonNullable<RoomItem['sunday']>) =>
		[s.time ? withAmPm(s.time) : null, dayDate(s.date), s.phase === 'over' ? 'Read only' : null]
			.filter(Boolean)
			.join(' · ');
	const glyph = (r: RoomItem) =>
		r.kind === 'sunday' ? 'calendar' : r.kind === 'leaders' || r.kind === 'ask' ? 'lock' : 'hash';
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
	<section class="group" data-tour={key === 'asks' ? 'chat-asks' : undefined}>
		<div class="cat">
			<button
				type="button"
				class="disc"
				aria-expanded={!shut[key]}
				aria-controls="rg-{key}"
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
		<div class="top">
			<h1 class="title">Chat</h1>
			<button type="button" class="jump" onclick={onjump}>
				<Icon name="search" size={16} />
				<span class="jw">Browse rooms</span>
				<kbd class="kbd-only">Ctrl K</kbd>
			</button>
		</div>

		<ul class="fixed">
			<li>
				<a
					class="item"
					href={MENTIONS_HREF}
					aria-current={path === MENTIONS_HREF ? 'page' : undefined}
				>
					<span class="glyph" aria-hidden="true"><Icon name="bell" size={18} /></span>
					<span class="name">Mentions and replies</span>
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
			<ul class="tail">
				{#if manage}
					<li>
						<a
							class="item"
							href="/my/chat/manage"
							aria-current={path.startsWith('/my/chat/manage') ? 'page' : undefined}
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
	{#if me}
		<div class="you">
			<ChatAvatar name={me} />
			<span class="me">{me}</span>
			<IconButton icon="cog" label="Your settings" href="/my/settings" />
		</div>
	{/if}
</nav>

<CreateChannel bind:open={createOpen} bind:place={createPlace} {mayCreate} />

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
		min-height: var(--side-row);
		padding: var(--s-1) var(--s-2);
		border-radius: var(--r-sm);
		color: var(--ink2);
		font-size: var(--t-sm);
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
	/* The person's own panel at the foot of the rail. */
	.you {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		padding: var(--s-2) var(--s-2) var(--s-2) var(--s-3);
		border-top: 1px solid var(--ln); /* raw-ok: a hairline over the person's panel */
		background: var(--sf);
	}
	.me {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		text-overflow: ellipsis;
		white-space: nowrap;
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
		/* The hub's own header and tab bar carry the person on a phone. */
		.you {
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
