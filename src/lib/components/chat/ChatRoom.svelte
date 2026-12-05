<script lang="ts">
	// One room: a header bar (# name | who can read it; Pins, People, Search and, for those who may
	// manage the room, a ••• menu), the messages as rows, the field, and one right column: the
	// thread when a message's thread is open (`?thread=<id>`), else the people in the room
	// (shown by default from 1280px, a sheet below that). A name opens that person's card. Messages come from the
	// hub's JSON door; the socket only nudges, the 20 second poll covers a dropped one. Marking a
	// room read refreshes the rail's counts at most every 10 seconds (in `Feed.markRead`).
	import { onDestroy, onMount, untrack } from 'svelte';
	import { page } from '$app/state';
	import { goto, invalidate, replaceState } from '$app/navigation';
	import { deserialize } from '$app/forms';
	import { Feed } from '#lib/chat-client.svelte.js';
	import { clock, roomSem, toneOf, type RoomItem } from '#lib/chat-ui.js';
	import { rise } from '#lib/motion.js';
	import Icon from '../Icon.svelte';
	import type { ChatMessage } from '#lib/chat.js';
	import IconButton from '../ui/IconButton.svelte';
	import Button from '../ui/Button.svelte';
	import Sheet from '../ui/Sheet.svelte';
	import Menu from '../ui/Menu.svelte';
	import ConfirmSheet from '../ui/ConfirmSheet.svelte';
	import MemberList from './MemberList.svelte';
	import ProfileCard from './ProfileCard.svelte';
	import Composer from './Composer.svelte';
	import MessageBody from './MessageBody.svelte';
	import MessageList from './MessageList.svelte';
	import PictureTile from './PictureTile.svelte';
	import ThreadPanel from './ThreadPanel.svelte';
	import WelcomeCard from './WelcomeCard.svelte';
	import CoverLines from './CoverLines.svelte';
	import CrewTicket from './CrewTicket.svelte';
	import VoiceJoin from './VoiceJoin.svelte';
	import VoiceBar from './VoiceBar.svelte';
	import { voice } from '#lib/voice-client.svelte.js';
	import type { ComponentProps } from 'svelte';
	import type { CrewTicket as CrewTicketInfo } from '#lib/chat-crew.js';

	interface RoomInfo {
		id: string;
		/** The room's kind and team pick its tile (`roomSem`). */
		kind?: RoomItem['kind'];
		team?: RoomItem['team'];
		label: string;
		seenBy: string;
		prompts: string[];
		mayPost: boolean;
		pin: boolean;
		/** Step 5: this person may attach pictures here. */
		pictures?: boolean;
		/** Step 5: a leader who may move a picture to the media library. */
		moveToLibrary?: boolean;
	}

	type Crew = {
		ticket: CrewTicketInfo;
		lines: ComponentProps<typeof CoverLines>['lines'];
		findCover: boolean;
	};

	// A Sunday crew room (step 3) adds its ticket and cover lines under the header.
	// `shared` and `embedded` (step 5, the live back-channel): the crew room inside a Sheet over the
	// cue screen. The Sheet owns the heading; the caller owns the feed (it keeps the neutral unread
	// count while the sheet is shut), and threads stay in the full room so no second sheet opens.
	let {
		room,
		sunday = null,
		shared = null,
		embedded = false
	}: { room: RoomInfo; sunday?: Crew | null; shared?: Feed | null; embedded?: boolean } = $props();
	// The ticket carries the date, so a crew room's heading is the crew itself.
	const heading = $derived(sunday ? `${sunday.ticket.service} crew` : room.label);

	const me = $derived(String(page.data.rota ?? '').split(' ')[0]);
	// The room is keyed on its id by its page, so these never need to follow a changed prop.
	// svelte-ignore state_referenced_locally
	const feed = shared ?? new Feed(room.id, me);
	// svelte-ignore state_referenced_locally
	const owned = !shared;
	// svelte-ignore state_referenced_locally
	const mayPostFirst = room.mayPost;

	const idFrom = (v: string | null) => (v && /^\d{1,12}$/.test(v) ? Number(v) : null);
	let threadId = $state<number | null>(idFrom(page.url.searchParams.get('thread')));
	const highlight = $derived(idFrom(/^#m(\d+)$/.exec(page.url.hash)?.[1] ?? null));

	let composer = $state<ReturnType<typeof Composer>>();
	let pinsOpen = $state(false);
	let pins = $state<ChatMessage[]>([]);

	onMount(() => {
		if (owned) feed.start(page.data.realtimeUrl as string | undefined);
		else void feed.load();
	});
	onDestroy(() => owned && feed.stop());

	// Every load marks the room read (the server moves it forward only).
	$effect(() => {
		if (feed.loads) untrack(() => feed.markRead());
	});

	const names = $derived(
		[
			...new Set(
				feed.messages.flatMap((m) => [m.who, ...(m.reactions ?? []).flatMap((r) => r.names)])
			)
		].filter((n) => n && n !== me)
	);

	// ---------- people and cards ----------

	// Today the column lists the first names already seen here (writers and reactors).
	const people = $derived(
		[...new Set([...(me ? [me] : []), ...names])].sort((a, b) => a.localeCompare(b))
	);
	let membersOpen = $state(false);
	let membersSheet = $state(false);
	let wide = $state(false);
	onMount(() => {
		const q = window.matchMedia('(min-width: 1280px)');
		const set = () => {
			wide = q.matches;
			membersOpen = q.matches;
		};
		set();
		q.addEventListener('change', set);
		return () => q.removeEventListener('change', set);
	});
	function toggleMembers() {
		if (wide) membersOpen = !membersOpen;
		else membersSheet = true;
	}
	let card = $state('');
	let cardOpen = $state(false);
	function openCard(name: string) {
		membersSheet = false;
		card = name;
		cardOpen = true;
	}

	// ---------- room settings (custom rooms, for those who may make rooms there) ----------

	const mayCreate = $derived(
		((page.data.chatRooms as { mayCreate?: string[] } | undefined)?.mayCreate ?? []) as string[]
	);
	const manageRoom = $derived(
		!embedded && room.kind === 'custom' && mayCreate.includes(room.team ?? 'everyone')
	);
	let archiveOpen = $state(false);
	let archiveProblem = $state('');
	async function archive() {
		archiveProblem = '';
		const fd = new FormData();
		fd.set('room', room.id);
		try {
			const res = await fetch('/my/chat/manage?/archiveRoom', {
				method: 'POST',
				body: fd,
				headers: { 'x-sveltekit-action': 'true' }
			});
			const r = deserialize(await res.text());
			if (r.type === 'success') {
				archiveOpen = false;
				await invalidate('chat:rooms');
				await goto('/my/chat');
				return;
			}
			archiveProblem = 'That room could not be archived.';
		} catch {
			archiveProblem = 'No connection. Try again in a moment.';
		}
	}
	const glyph = $derived(
		room.kind === 'sunday' || sunday
			? 'calendar'
			: room.kind === 'leaders' || room.kind === 'ask' || room.id.startsWith('ask:')
				? 'lock'
				: 'hash'
	);

	// ---------- pins ----------

	async function loadPins() {
		try {
			const res = await fetch(`/my/chat/api?room=${encodeURIComponent(room.id)}&pins=1`, {
				headers: { accept: 'application/json' }
			});
			if (res.ok) pins = ((await res.json()) as { pins: ChatMessage[] }).pins;
		} catch {
			// Offline: the count stays as it was.
		}
	}
	// The count follows the pinned messages in view; the full list is fetched when it changes
	// and again when the sheet opens.
	const pinSig = $derived(
		feed.messages
			.filter((m) => m.pinned)
			.map((m) => m.id)
			.join(',')
	);
	$effect(() => {
		void pinSig;
		untrack(() => void loadPins());
	});

	async function unpin(id: number) {
		await feed.setPin(id, false);
		await loadPins();
	}

	function jumpTo(id: number) {
		pinsOpen = false;
		const el = document.getElementById(`m${id}`);
		el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
		const u = new URL(page.url.href);
		u.hash = `m${id}`;
		replaceState(u, {});
	}

	// ---------- threads ----------

	function openThread(id: number) {
		threadId = id;
		const u = new URL(page.url.href);
		u.searchParams.set('thread', String(id));
		replaceState(u, {});
	}
	function closeThread() {
		threadId = null;
		const u = new URL(page.url.href);
		u.searchParams.delete('thread');
		replaceState(u, {});
	}
</script>

<section class="room" class:embedded aria-label={room.label}>
	{#if embedded}
		<p class="seen">{room.seenBy}</p>
	{:else}
		<header class="head">
			<span class="back">
				<IconButton icon="arrow-left" label="Back to rooms" href="/my/chat" />
			</span>
			<span class="glyph" aria-hidden="true"><Icon name={glyph} size={20} /></span>
			<h1>{heading}</h1>
			<span class="bar" aria-hidden="true"></span>
			<p class="topic">{room.seenBy}</p>
			<div class="tools">
				<VoiceJoin room={room.id} label={heading} />
				{#if pins.length || room.pin}
					<span class="pinbtn">
						<IconButton
							icon="pushpin"
							label={pins.length ? `Pinned messages, ${pins.length}` : 'Pinned messages'}
							onclick={() => {
								pinsOpen = true;
								void loadPins();
							}}
						/>
						{#if pins.length}<span class="n" aria-hidden="true">{pins.length}</span>{/if}
					</span>
				{/if}
				<IconButton
					icon="team"
					label={membersOpen && wide ? 'Hide people' : 'Show people'}
					aria-pressed={wide ? membersOpen : undefined}
					onclick={toggleMembers}
				/>
				<IconButton icon="search" label="Search the hub" href="/search" />
				{#if manageRoom}
					<Menu
						icon="more"
						label="Room settings"
						items={[
							{ label: 'Rooms and shelf', href: '/my/chat/manage' },
							{ label: 'Archive this room', onselect: () => (archiveOpen = true), danger: true }
						]}
					/>
				{/if}
			</div>
		</header>
	{/if}

	<div class="panes">
		<div class="main">
			{#if feed.gone}
				<p class="closed">This room is not available.</p>
			{:else}
				{#if sunday && !embedded}
					<div class="crew">
						<CrewTicket ticket={sunday.ticket} />
						<CoverLines lines={sunday.lines} findCover={sunday.findCover} />
					</div>
				{/if}
				<MessageList
					{feed}
					readUpTo={feed.openedAt ?? Number.MAX_SAFE_INTEGER}
					{highlight}
					label="{room.label} messages"
					onreply={embedded ? undefined : openThread}
					moveToLibrary={room.moveToLibrary}
					onedit={(body) => composer?.fill(body)}
					onperson={embedded ? undefined : openCard}
				>
					{#snippet empty()}
						<WelcomeCard
							label={heading}
							sem={roomSem({ kind: room.kind ?? 'custom', team: room.team ?? null })}
							seenBy={room.seenBy}
							prompts={room.prompts}
							onprompt={mayPostFirst ? (words) => composer?.fill(words) : undefined}
						/>
					{/snippet}
				</MessageList>
				<div class="dock">
					{#if !embedded && voice.room === room.id}
						<div class="vdock"><VoiceBar compact /></div>
					{/if}
					{#if feed.mayPost}
						<Composer
							bind:this={composer}
							onsend={(body) => feed.send(body)}
							onpicture={room.pictures
								? (pic, caption) => feed.sendPicture(pic, caption)
								: undefined}
							onemoji={(e) => feed.recordEmoji(e)}
							placeholder={sunday
								? 'Message the crew'
								: room.id.startsWith('ask:')
									? 'Write to the leaders'
									: `Message #${room.label}`}
							{names}
						>
							{#snippet extra()}
								{#if !embedded}<VoiceJoin variant="composer" room={room.id} label={heading} />{/if}
							{/snippet}
						</Composer>
					{:else if feed.loaded && sunday && sunday.ticket.phase !== 'open'}
						<p class="closed">
							{sunday.ticket.phase === 'archived'
								? 'This crew room is archived. Leaders can still read it.'
								: 'Read only after pack-down. The words stay here for the crew until Wednesday.'}
						</p>
					{:else if feed.loaded}
						<p class="closed">You can read this room. Posting is closed.</p>
					{/if}
				</div>
			{/if}
		</div>
		{#if !threadId && !embedded && membersOpen && wide}
			<aside class="people" aria-label="People in this room">
				<MemberList
					groups={[
						{ key: 'here', label: 'In this room', people: people.map((name) => ({ name })) }
					]}
					onperson={openCard}
				/>
			</aside>
		{/if}
		{#if threadId && !embedded}
			{#key threadId}
				<ThreadPanel
					room={room.id}
					rootId={threadId}
					roomLabel={heading}
					{me}
					roomLoads={feed.loads}
					onclose={closeThread}
					onchange={() => void feed.load()}
				/>
			{/key}
		{/if}
	</div>
</section>

<Sheet
	bind:open={membersSheet}
	title="People in this room"
	side="right"
	size="tall"
	closeLabel="Close"
>
	<MemberList
		groups={[{ key: 'here', label: 'In this room', people: people.map((name) => ({ name })) }]}
		onperson={openCard}
	/>
</Sheet>

<ProfileCard
	bind:open={cardOpen}
	name={card}
	me={card === me}
	place="In {heading}"
	onmention={feed.mayPost ? (n) => composer?.append(`@${n} `) : undefined}
/>

{#if manageRoom}
	<ConfirmSheet
		bind:open={archiveOpen}
		title="Archive {heading}?"
		confirmLabel="Archive room"
		onconfirm={archive}
	>
		<p>It leaves the list for everyone. Its messages stay, and leaders can still read them.</p>
		{#if archiveProblem}<p role="alert">{archiveProblem}</p>{/if}
	</ConfirmSheet>
{/if}

<Sheet bind:open={pinsOpen} title="Pinned messages" side="right" size="tall" closeLabel="Close">
	{#if pins.length}
		<ul class="pinlist">
			{#each pins as m (m.id)}
				<li class="pin" in:rise>
					<p class="meta">
						<span class="ini" data-hue={toneOf(m.who)} aria-hidden="true">{m.who.slice(0, 1)}</span>
						{m.who}
						<time datetime={m.at}>{clock(m.at)}</time>
					</p>
					{#if m.body}<MessageBody body={m.body} {me} />{/if}
					{#if m.picture}<PictureTile picture={m.picture} />{/if}
					<div class="acts">
						<Button variant="quiet" size="sm" onclick={() => jumpTo(m.id)}>Show in the room</Button>
						{#if room.pin}
							<Button variant="quiet" size="sm" onclick={() => unpin(m.id)}>Unpin</Button>
						{/if}
					</div>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="closed">Nothing is pinned yet. Pin a message to keep it handy for everyone.</p>
	{/if}
</Sheet>

<style>
	.room {
		display: flex;
		flex-direction: column;
		height: 100%;
		min-height: 0;
		min-width: 0;
	}
	.seen {
		flex: none;
		margin: 0;
		padding: 0 0 var(--s-2);
		color: var(--ink2);
		font-size: var(--t-xs);
	}
	/* Inside the live Sheet: the Sheet pads and scrolls, so the room fills it edge to edge. */
	.embedded .dock {
		padding-inline: 0;
	}
	/* The header: back (phones), the room's tile, its name over who can read it, Pinned. */
	/* The header bar: # name | who can read it, then the room's tools at the end. */
	.head {
		flex: none;
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--s-12);
		padding: var(--s-1) var(--s-2) var(--s-1) var(--s-4);
		border-bottom: 1px solid var(--ln); /* raw-ok: a hairline under the room's heading */
		box-shadow: var(--e-1);
	}
	.back {
		display: inline-flex;
		margin-inline-start: calc(var(--s-2) * -1);
	}
	.glyph {
		flex: none;
		display: inline-grid;
		color: var(--ink2);
	}
	h1 {
		flex: none;
		max-width: 50%;
		margin: 0;
		overflow: hidden;
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-head);
		line-height: var(--lh-head);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.bar {
		flex: none;
		width: 1px; /* raw-ok: a hairline divider */
		height: var(--s-5);
		background: var(--ln2);
	}
	.topic {
		flex: 1;
		min-width: 0;
		margin: 0;
		overflow: hidden;
		color: var(--ink2);
		font-size: var(--t-sm);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.tools {
		flex: none;
		display: flex;
		align-items: center;
		gap: var(--s-h);
		margin-inline-start: auto;
	}
	.pinbtn {
		position: relative;
		display: inline-flex;
	}
	/* The pin count rides on the icon's corner. */
	.n {
		position: absolute;
		top: 0;
		inset-inline-end: 0;
		display: grid;
		place-items: center;
		min-width: var(--s-4);
		height: var(--s-4);
		padding: 0 var(--s-h);
		border-radius: var(--r-pill);
		background: var(--ink);
		color: var(--card);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		font-variant-numeric: tabular-nums;
		line-height: var(--lh-none);
		pointer-events: none;
	}
	/* The people column (from 1280px; a sheet below that). */
	.people {
		flex: none;
		width: calc(var(--s-16) * 3.75);
		overflow-y: auto;
		border-inline-start: 1px solid var(--ln); /* raw-ok: a hairline beside the people column */
		background: var(--page);
	}
	.panes {
		flex: 1;
		min-height: 0;
		display: flex;
	}
	.main {
		flex: 1;
		min-width: 0;
		min-height: 0;
		display: flex;
		flex-direction: column;
	}
	.crew {
		flex: none;
		padding-bottom: var(--s-3);
		border-bottom: 1px solid var(--ln); /* raw-ok: a hairline under the ticket and lines */
	}
	/* The field docks at the foot, a soft fade above it so words slide under, not into, it. */
	.dock {
		position: relative;
		flex: none;
		padding: var(--s-1) var(--s-4) var(--s-3);
	}
	/* A phone's voice bar sits over the composer pill in the room it belongs to (DESIGN.md "Voice rooms"). */
	.vdock {
		margin-bottom: var(--s-2);
		border-radius: var(--r-card);
		overflow: hidden;
	}
	@media (min-width: 1024px) {
		.vdock {
			display: none;
		}
	}
	.dock::before {
		content: '';
		position: absolute;
		inset-inline: 0;
		bottom: 100%;
		height: var(--s-4);
		background: linear-gradient(to bottom, transparent, var(--sf));
		pointer-events: none;
	}
	.embedded .dock::before {
		display: none;
	}
	.closed {
		margin: var(--s-3) var(--s-4);
		padding: var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf2);
		color: var(--ink2);
		font-size: var(--t-sm);
		text-align: center;
	}
	.pinlist {
		display: grid;
		gap: var(--s-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.pin {
		display: grid;
		gap: var(--s-2);
		padding: var(--s-3);
		border-radius: var(--r-lg);
		background: var(--card);
		box-shadow: var(--ring);
	}
	.meta {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		color: var(--ink);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.meta time {
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-regular);
	}
	.ini {
		display: grid;
		place-items: center;
		width: var(--s-6);
		height: var(--s-6);
		border-radius: var(--r-pill);
		background: var(--huebg);
		color: var(--hue);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		text-transform: uppercase;
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1);
		margin-inline: calc(var(--s-2) * -1);
	}
	/* A phone: the name takes the room the topic had; who can read it is in the welcome card. */
	@media (max-width: 639.98px) {
		.head {
			gap: var(--s-1);
			padding-inline: var(--s-2) var(--s-1);
		}
		h1 {
			flex: 1;
			max-width: none;
			min-width: 0;
		}
		.bar,
		.topic {
			display: none;
		}
		.dock {
			padding-inline: var(--s-3);
			padding-bottom: var(--s-2);
		}
	}
	@media (min-width: 1024px) {
		.back {
			display: none;
		}
	}
</style>
