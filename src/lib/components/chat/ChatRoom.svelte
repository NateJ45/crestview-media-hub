<script lang="ts">
	// One room: a header (name, who can read it, Pins), the messages, the field, and a thread
	// panel on the right when a message's thread is open (`?thread=<id>`). Messages come from the
	// hub's JSON door; the socket only nudges, the 20 second poll covers a dropped one. Marking a
	// room read refreshes the rail's counts at most every 10 seconds (in `Feed.markRead`).
	import { onDestroy, onMount, untrack } from 'svelte';
	import { page } from '$app/state';
	import { replaceState } from '$app/navigation';
	import { Feed } from '#lib/chat-client.svelte.js';
	import { clock } from '#lib/chat-ui.js';
	import type { ChatMessage } from '#lib/chat.js';
	import IconButton from '../ui/IconButton.svelte';
	import Button from '../ui/Button.svelte';
	import Sheet from '../ui/Sheet.svelte';
	import Composer from './Composer.svelte';
	import MessageBody from './MessageBody.svelte';
	import MessageList from './MessageList.svelte';
	import PictureTile from './PictureTile.svelte';
	import ThreadPanel from './ThreadPanel.svelte';
	import WelcomeCard from './WelcomeCard.svelte';
	import CoverLines from './CoverLines.svelte';
	import CrewTicket from './CrewTicket.svelte';
	import type { ComponentProps } from 'svelte';
	import type { CrewTicket as CrewTicketInfo } from '#lib/chat-crew.js';

	interface RoomInfo {
		id: string;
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
			<div class="titles">
				<h1>{heading}</h1>
				<p class="sub">{room.seenBy}</p>
			</div>
			{#if pins.length || room.pin}
				<span class="pins">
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
				>
					{#snippet empty()}
						<WelcomeCard
							label={heading}
							seenBy={room.seenBy}
							prompts={room.prompts}
							onprompt={mayPostFirst ? (words) => composer?.fill(words) : undefined}
						/>
					{/snippet}
				</MessageList>
				<div class="dock">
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
									: `Message ${room.label}`}
							{names}
						/>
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
		{#if threadId && !embedded}
			{#key threadId}
				<ThreadPanel
					room={room.id}
					rootId={threadId}
					{me}
					roomLoads={feed.loads}
					onclose={closeThread}
					onchange={() => void feed.load()}
				/>
			{/key}
		{/if}
	</div>
</section>

<Sheet bind:open={pinsOpen} title="Pinned messages" side="right" size="tall" closeLabel="Close">
	{#if pins.length}
		<ul class="pinlist">
			{#each pins as m (m.id)}
				<li class="pin">
					<p class="meta">{m.who} <span>· {clock(m.at)}</span></p>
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
	.head {
		flex: none;
		display: flex;
		align-items: center;
		gap: var(--s-2);
		padding: var(--s-2) var(--s-4);
		border-bottom: 1px solid var(--ln); /* raw-ok: a hairline under the room's heading */
	}
	.back {
		display: inline-flex;
	}
	.titles {
		flex: 1;
		min-width: 0;
	}
	h1 {
		margin: 0;
		font-size: var(--t-lg);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-head);
		line-height: var(--lh-head);
	}
	.sub {
		margin: 0;
		overflow: hidden;
		color: var(--ink2);
		font-size: var(--t-xs);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.pins {
		position: relative;
		display: inline-flex;
	}
	.n {
		position: absolute;
		top: 0;
		inset-inline-end: 0;
		display: grid;
		place-items: center;
		min-width: var(--s-4);
		height: var(--s-4);
		padding: 0 var(--s-1);
		border-radius: var(--r-pill);
		background: var(--sf2);
		box-shadow: var(--ring-firm);
		color: var(--ink);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		line-height: var(--lh-none);
		pointer-events: none;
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
		padding-bottom: var(--s-2);
		border-bottom: 1px solid var(--ln); /* raw-ok: a hairline under the ticket and lines */
	}
	.dock {
		flex: none;
		padding: var(--s-2) var(--s-4) var(--s-3);
	}
	.closed {
		margin: var(--s-3) var(--s-4);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.pinlist {
		display: grid;
		gap: var(--s-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.pin {
		padding: var(--s-3);
		border-radius: var(--r-lg);
		background: var(--sf2);
	}
	.meta {
		margin: 0 0 var(--s-1);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
	.meta span {
		font-weight: var(--w-regular);
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1);
		margin-top: var(--s-2);
	}
	@media (min-width: 1024px) {
		.back {
			display: none;
		}
	}
</style>
