<script lang="ts">
	// The Chat place (docs/REFERENCE.md "Team chat", DESIGN.md "Chat"). From 1024px a room rail beside the
	// main slot, filling the page panel with no page scroll (each column scrolls inside). Below
	// 1024px it is two screens: /my/chat is the room list alone, and any other chat route shows its
	// own screen with the rail hidden. Ctrl or Cmd K inside Chat opens "Jump to" instead of the
	// site search (this frame catches it first).
	//
	// The phone's chat home (DESIGN.md "Chat on a phone"): the places strip down the left (Messages,
	// You, then one tile per area), and beside it the chosen area's panel: a band in the area's hue,
	// its name and how many people, a search field (Jump to), Create room and Events, then its rooms.
	// The chosen area is `?area=` on /my/chat, so Back and a shared link land on the same place.
	import { page } from '$app/state';
	import { onMount, untrack, type Snippet } from 'svelte';
	import { preloadCode } from '$app/navigation';
	import { roomExtras, roomMemory, roomOfLink, roomOnScreen } from '#lib/chat-instant-client.js';
	import { WARM_AGAIN_MS, warmPlan } from '#lib/chat-instant.js';
	import { railHold } from '#lib/chat-seen.svelte.js';
	import { groupRooms, type DmItem, type PlaceTile, type RoomItem } from '#lib/chat-ui.js';
	import { roomSem } from '#lib/chat-ui.js';
	import { sem as lookup } from '#lib/semantics.js';
	import type { TeamId } from '#lib/teams.js';
	import Icon from '../Icon.svelte';
	import IconButton from '../ui/IconButton.svelte';
	import CreateChannel from './CreateChannel.svelte';
	import JumpTo from './JumpTo.svelte';
	import PlacesStrip from './PlacesStrip.svelte';
	import RoomRail from './RoomRail.svelte';
	import VoiceBar from './VoiceBar.svelte';
	import { voice } from '#lib/voice-client.svelte.js';
	import { clockStyle } from '#lib/chat-ui.js';
	import { DEFAULT_PREFS, type ChatPrefs } from '#lib/chat-prefs.js';
	import KeysSheet from './KeysSheet.svelte';

	let {
		rooms,
		mayCreate,
		children,
		mayAsk = false,
		directs = null
	}: {
		rooms: RoomItem[];
		mayCreate: (TeamId | 'everyone')[];
		children: Snippet;
		/** Not a leader: the rail offers "Ask the leaders". */
		mayAsk?: boolean;
		/** Direct messages (chatDirect on, adults only); null hides the section. */
		directs?: DmItem[] | null;
	} = $props();

	// Voice (docs/REFERENCE.md "Team chat", "Voice"): this frame is a voice surface, so the call lives while
	// Chat is open and ends when the person leaves it (the live cue screen's Talk is the other one).
	const voiceRooms = $derived((page.data.voice as { rooms: string[] } | null)?.rooms ?? null);
	$effect(() => voice.mount());
	$effect(() => {
		if (voiceRooms) return voice.watch(voiceRooms, page.data.realtimeUrl as string | undefined);
	});

	// In the call's own room the bar sits over the composer instead (ChatRoom).
	const ownBar = $derived(
		!!voice.room && (page.data.room as { id?: string } | undefined)?.id === voice.room
	);
	const path = $derived(page.url.pathname.replace(/\/$/, ''));
	const isIndex = $derived(path === '/my/chat');
	const isDmHome = $derived(path === '/my/chat/dm');
	let jumpOpen = $state(false);

	// The places strip: Messages (chatDirect), You, then each area the rail would draw.
	const grouped = $derived(groupRooms(rooms));
	const sum = (list: { unread: number }[]) => list.reduce((n, r) => n + r.unread, 0);
	const MADE_SEM: Record<string, string> = {
		'made-info': 'chat-room-info',
		'made-projects': 'chat-room-event',
		'made-jobs': 'chat-room-job',
		'made-learning': 'chat-room-learn',
		'made-kit': 'chat-room-kit',
		'made-faith': 'chat-room-faith',
		'made-newcomers': 'chat-room-first'
	};
	const areaSem = (key: string) =>
		MADE_SEM[key] ??
		(key === 'sunday'
			? 'chat-room-crew'
			: key === 'asks'
				? 'chat-room-ask'
				: key === 'other'
					? 'chat-oversight'
					: roomSem({
							kind: key === 'leaders' ? 'leaders' : 'team',
							team: key === 'everyone' || key === 'leaders' ? null : (key as TeamId)
						}));
	const areas = $derived<(PlaceTile & { count: number })[]>([
		...grouped.groups.map((g) => ({
			key: g.key,
			label: g.label,
			sem: areaSem(g.key),
			href: `/my/chat?area=${g.key}`,
			unread: sum(g.rooms),
			count: g.rooms.length
		})),
		...(grouped.other.length
			? [
					{
						key: 'other',
						label: 'Other teams',
						sem: 'chat-oversight',
						href: '/my/chat?area=other',
						unread: sum(grouped.other),
						count: grouped.other.length
					}
				]
			: [])
	]);
	const top = $derived<PlaceTile[]>([
		...(directs
			? [
					{
						key: 'dm',
						label: 'Messages',
						sem: 'chat-room-dm',
						href: '/my/chat/dm',
						unread: sum(directs)
					}
				]
			: []),
		{
			key: 'you',
			label: 'Mentions and asks',
			sem: 'chat-mentions',
			href: '/my/chat?area=you',
			unread: grouped.ask?.unread ?? 0
		}
	]);
	// The chosen area: the link's, else the first with something unread, else the first.
	const area = $derived.by(() => {
		if (isDmHome) return 'dm';
		const asked = page.url.searchParams.get('area');
		if (asked && (asked === 'you' || areas.some((a) => a.key === asked))) return asked;
		return (areas.find((a) => a.unread > 0) ?? areas[0])?.key ?? 'you';
	});
	const chosen = $derived(areas.find((a) => a.key === area) ?? null);
	const members = $derived(
		(page.data.chatAreas as Record<string, number> | undefined)?.[area] ?? null
	);
	const createHere = $derived(
		(mayCreate as string[]).includes(area) ? (area as TeamId | 'everyone') : null
	);
	let createOpen = $state(false);
	let createPlace = $state<TeamId | 'everyone' | ''>('');
	const eventsHref = (key: string) => (key === 'sunday' ? '/my/this-sunday' : '/my/events');

	// Below 1024px the phone header scrolls with the page and its height changes with the text
	// size, so the frame measures where it starts and fills the rest above the tab bar.
	function fill(el: HTMLElement) {
		const set = () => {
			const top = el.getBoundingClientRect().top + window.scrollY;
			el.style.setProperty('--chat-top', `${Math.max(0, Math.round(top))}px`);
		};
		set();
		window.addEventListener('resize', set);
		return { destroy: () => window.removeEventListener('resize', set) };
	}

	// The person's own appearance choices (Settings; D1 chat_prefs) as data-* on the frame, so the
	// message list and the bar read them in CSS. The 12 or 24 hour clock is set in the browser only.
	const prefs = $derived(
		(page.data.chatMe as { prefs?: ChatPrefs } | undefined)?.prefs ?? DEFAULT_PREFS
	);
	$effect(() => {
		clockStyle.h24 = prefs.clock24;
	});

	let keysOpen = $state(false);
	function key(e: KeyboardEvent) {
		if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
			e.preventDefault();
			e.stopImmediatePropagation();
			jumpOpen = true;
			return;
		}
		// "?" outside a field shows the keys (Settings, Keybinds has the same list).
		const t = e.target as HTMLElement | null;
		const typing = !!t?.closest('input, textarea, select, [contenteditable="true"]');
		if (e.key === '?' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
			e.preventDefault();
			keysOpen = true;
		}
	}

	// Instant room switching (docs/REFERENCE.md "Team chat"; src/lib/chat-instant.ts): a room is got
	// ready before it is asked for, so a click finds it in the tab's memory. Warming is the same GET
	// the room makes when it opens; it never marks anything read.
	//   - a pointer over, a finger on or the keyboard focus on any of Chat's own room links;
	//   - once Chat is open, every room in the list (the ones with something new first), one after
	//     another, and again every so often before the copies grow old; in between, any room whose
	//     unread count changes. A connection that asks to save data gets only a few.
	const WARM_GAP_MS = 250;
	function warmLinks(node: HTMLElement) {
		const go = (e: Event) => {
			const id = roomOfLink(e.target as Element | null);
			if (!id) return;
			railHold(); // a click may follow: the list is not read again just now
			if (id !== roomOnScreen()) {
				roomMemory?.warm(id);
				roomExtras?.warm(id);
			}
		};
		const opts = { passive: true } as const;
		node.addEventListener('pointerover', go, opts);
		node.addEventListener('touchstart', go, opts);
		node.addEventListener('focusin', go, opts);
		return {
			destroy() {
				node.removeEventListener('pointerover', go);
				node.removeEventListener('touchstart', go);
				node.removeEventListener('focusin', go);
			}
		};
	}
	const warmedAt = new Map<string, number>();
	let warmTimers: ReturnType<typeof setTimeout>[] = [];
	let warmedOnce = false;
	let fullDue = true;
	let pass = $state(0);
	$effect(() => {
		void pass;
		const all = [...rooms, ...(directs ?? [])].map((r) => ({ id: r.id, unread: r.unread }));
		untrack(() => {
			if (!roomMemory) return;
			const few = !!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
			const want = warmPlan({ rooms: all, here: roomOnScreen(), warmedAt, full: fullDue, few });
			const lead = warmedOnce ? 0 : 4 * WARM_GAP_MS; // the open room loads first
			warmedOnce = true;
			fullDue = false;
			const unreadOf = new Map(all.map((r) => [r.id, r.unread]));
			want.forEach((id, i) => {
				warmedAt.set(id, unreadOf.get(id) ?? 0);
				warmTimers.push(
					setTimeout(
						() => {
							roomMemory?.warm(id);
							roomExtras?.warm(id);
						},
						lead + i * WARM_GAP_MS
					)
				);
			});
		});
	});
	// The copies are kept half an hour: a full pass again before then, only while the tab is shown
	// (and once on coming back to it after longer).
	$effect(() => {
		let last = Date.now();
		const again = () => {
			if (document.hidden || Date.now() - last < WARM_AGAIN_MS) return;
			last = Date.now();
			fullDue = true;
			pass++;
		};
		const t = setInterval(again, 60_000);
		document.addEventListener('visibilitychange', again);
		return () => {
			clearInterval(t);
			document.removeEventListener('visibilitychange', again);
		};
	});
	$effect(() => () => {
		warmTimers.forEach(clearTimeout);
		warmTimers = [];
	});
	// The room screen's code, fetched once Chat is open, so the first click from the list of rooms
	// does not wait for it either.
	onMount(() => {
		void preloadCode('/(team)/my/chat/r/[room]').catch(() => {});
	});
</script>

<svelte:window onkeydowncapture={key} />
<svelte:head><title>Chat</title></svelte:head>

<div
	class="chat"
	class:index={isIndex}
	class:home={isIndex || isDmHome}
	data-chat-density={prefs.density}
	data-chat-avatars={prefs.avatars ? 'on' : 'off'}
	data-chat-spacing={prefs.spacing}
	use:fill
	use:warmLinks
>
	<div class="places">
		<PlacesStrip {top} {areas} current={area} />
	</div>
	<aside class="side">
		{#if area !== 'dm'}
			{@const s = lookup(chosen ? chosen.sem : 'chat-mentions')}
			<header class="area" aria-labelledby="chat-area-h">
				<div class="band" data-hue={s.hue} aria-hidden="true">
					<Icon name={s.icon} size={28} stroke={2} />
				</div>
				<h1 id="chat-area-h" class="an">
					{chosen ? chosen.label : 'Mentions and asks'}
				</h1>
				<p class="am">
					{#if chosen && members !== null}
						{members} {members === 1 ? 'person' : 'people'}
					{:else if chosen}
						{chosen.count} {chosen.count === 1 ? 'room' : 'rooms'}
					{:else}
						What names you, and your tools
					{/if}
				</p>
				<div class="acts">
					<button type="button" class="find" onclick={() => (jumpOpen = true)}>
						<Icon name="search" size={18} />
						<span>Search rooms</span>
					</button>
					{#if createHere}
						<IconButton
							icon="plus"
							label="Create a room in {chosen?.label ?? 'this area'}"
							onclick={() => {
								createPlace = createHere ?? '';
								createOpen = true;
							}}
						/>
					{/if}
					{#if chosen}
						<IconButton
							icon="calendar"
							label={area === 'sunday' ? 'This Sunday' : 'Events'}
							href={eventsHref(area)}
						/>
					{/if}
				</div>
			</header>
		{/if}
		<RoomRail
			{rooms}
			{mayCreate}
			{mayAsk}
			{directs}
			area={isIndex ? area : null}
			onjump={() => (jumpOpen = true)}
		/>
	</aside>
	<div class="main">
		{#if voiceRooms && !ownBar}<div class="vphone"><VoiceBar compact /></div>{/if}
		{@render children()}
	</div>
</div>

<JumpTo bind:open={jumpOpen} {rooms} />
<CreateChannel bind:open={createOpen} bind:place={createPlace} {mayCreate} />
<KeysSheet bind:open={keysOpen} />

<style>
	.chat {
		display: flex;
		flex-direction: column;
		height: calc(100dvh - var(--chat-top, 0px) - var(--above-bar));
		min-height: 0;
		background: var(--sf);
	}
	.side {
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
		background: var(--page);
	}
	.main {
		flex: 1;
		min-height: 0;
		min-width: 0;
		display: flex;
		flex-direction: column;
	}
	/* A phone shows one screen at a time: the room list, or the page that was opened. */
	.chat.index .main,
	.chat:not(.index) .side {
		display: none;
	}
	/* The places strip shows on a phone's chat home only (the room list and Messages). */
	.places {
		display: none;
	}
	.chat.home {
		flex-direction: row;
	}
	.chat.home .places {
		display: flex;
	}
	/* The area panel's head: a band in the area's hue, its name, how many, then search and tools. */
	.area {
		flex: none;
		display: grid;
		gap: var(--s-1);
		padding: 0 var(--s-3) var(--s-3);
		border-bottom: 1px solid var(--ln); /* raw-ok: a hairline under the area's head */
	}
	.band {
		display: grid;
		place-items: center end;
		height: var(--s-16);
		margin: 0 calc(var(--s-3) * -1) var(--s-2);
		padding-inline-end: var(--s-4);
		background: var(--huebg);
		color: var(--hue);
		border-start-start-radius: var(--r-lg);
	}
	.an {
		margin: 0;
		font-size: var(--t-xl);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-head);
		line-height: var(--lh-head);
	}
	.am {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.acts {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin-top: var(--s-2);
	}
	.find {
		flex: 1;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--s-2);
		min-width: 0;
		min-height: var(--tap);
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-pill);
		background: var(--sf2);
		color: var(--ink2);
		font: inherit;
		font-size: var(--t-base);
		cursor: pointer;
	}
	.find span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	@media (min-width: 1024px) {
		.vphone {
			display: none;
		}
		.chat {
			display: grid;
			grid-template-columns: calc(var(--s-16) * 4.25) minmax(0, 1fr);
			height: calc(100dvh - 2 * var(--frame) - var(--rail-h));
		}
		.chat.index .main,
		.chat:not(.index) .side {
			display: flex;
		}
		.chat.home .places,
		.area {
			display: none;
		}
		.side {
			border-inline-end: 1px solid var(--ln); /* raw-ok: a hairline between the rail and the room */
		}
	}
</style>
