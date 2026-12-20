<script lang="ts">
	// The Chat place (docs/REFERENCE.md "Team chat", DESIGN.md "Chat"). From 1024px a room rail beside the
	// main slot, filling the page panel with no page scroll (each column scrolls inside). Below
	// 1024px it is two screens: /my/chat is the room list alone, and any other chat route shows its
	// own screen with the rail hidden. Ctrl or Cmd K inside Chat opens "Jump to" instead of the
	// site search (this frame catches it first).
	//
	// The phone's chat home (DESIGN.md "Chat on a phone", Nathan 2026-12-06): one page, the same plain
	// list of channels under category headings the wide rail draws, unread counts at the right, one
	// tap into a room. The places strip of circles and its area panel are shelved (`PlacesStrip`
	// stays in the kit, drawn by nothing); an old `?area=` link just opens the list.
	import { singleKeys } from '#lib/single-keys.svelte.js';
	import { page } from '$app/state';
	import { onMount, untrack, type Snippet } from 'svelte';
	import { goto, invalidate, preloadCode } from '$app/navigation';
	import { markRoom, readAll } from '#lib/chat-me.js';
	import { roomMarks } from '#lib/chat-marks.svelte.js';
	import { roomExtras, roomMemory, roomOfLink, roomOnScreen } from '#lib/chat-instant-client.js';
	import { WARM_AGAIN_MS, WARM_GAP_MS, warmDelay, warmPlan } from '#lib/chat-instant.js';
	import { railHold } from '#lib/chat-seen.svelte.js';
	import { groupRooms, roomHref, type DmItem, type RoomItem } from '#lib/chat-ui.js';
	import type { TeamId } from '#lib/teams.js';
	import JumpTo from './JumpTo.svelte';
	import RoomRail from './RoomRail.svelte';
	import VoiceBar from './VoiceBar.svelte';
	import { voice } from '#lib/voice-client.svelte.js';
	import { clockStyle } from '#lib/chat-ui.js';
	import { DEFAULT_PREFS, type ChatPrefs } from '#lib/chat-prefs.js';
	import KeysSheet from './KeysSheet.svelte';
	import ConnectionBar from './ConnectionBar.svelte';
	import { connection } from '#lib/chat-connection.svelte.js';
	import { noteVisit } from '#lib/chat-jump.js';
	import { nextRegion, REGIONS, type Region } from '#lib/chat-keys.js';
	import { chatSearch } from '#lib/chat-search.svelte.js';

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
	let jumpOpen = $state(false);

	// The connection (docs/REFERENCE.md "Team chat", "Connection"): the browser's own online and
	// offline events feed the slim bar; when the connection comes back the room list is read once
	// more (each open room reads itself and sends what waited: chat-client.svelte.ts).
	$effect(() => connection.start());
	$effect(() => connection.onBack(() => void invalidate('chat:rooms')));

	// The rooms this tab has been in, newest first (memory only), for the switcher's "back".
	let visited = $state<string[]>([]);
	$effect(() => {
		const r = page.params.room;
		if (r)
			visited = noteVisit(
				untrack(() => visited),
				r
			);
	});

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

	// Rooms in the order the rail draws them, for Alt+Up and Alt+Down.
	const order = $derived.by(() => {
		const g = groupRooms(rooms);
		return [
			...g.groups.flatMap((x) => x.rooms),
			...(g.ask ? [g.ask] : []),
			...g.other,
			...(directs ?? [])
		];
	});
	function stepRoom(dir: 1 | -1, unreadOnly: boolean) {
		const n = order.length;
		if (!n) return;
		const here = order.findIndex((r) => r.id === page.params.room);
		const from = here < 0 ? (dir > 0 ? -1 : n) : here;
		for (let i = 1; i <= n; i++) {
			const r = order[(((from + dir * i) % n) + n) % n];
			if (r.id !== page.params.room && (!unreadOnly || r.unread > 0)) {
				void goto(roomHref(r.id));
				return;
			}
		}
	}
	const OVERLAY =
		'dialog[open], [aria-modal="true"], [role="dialog"], [role="menu"], [role="listbox"], [popover]:popover-open';
	async function markHere() {
		const id = page.params.room;
		if (!id) return;
		roomMarks.pending[id] = 0;
		try {
			await markRoom(id, true);
			await invalidate('chat:rooms');
		} finally {
			delete roomMarks.pending[id];
		}
	}
	/** Keys that run after the room's own (a field, a message, a menu get theirs first). */
	function late(e: KeyboardEvent) {
		if (e.defaultPrevented || e.isComposing || jumpOpen || keysOpen) return;
		const t = e.target as HTMLElement | null;
		const typing = !!t?.closest('input, textarea, select, [contenteditable="true"]');
		if (e.key === 'Escape') {
			if (document.querySelector(OVERLAY)) return;
			e.preventDefault();
			if (e.shiftKey) void readAll().then((ok) => (ok ? invalidate('chat:rooms') : undefined));
			else void markHere();
			return;
		}
		// Type anywhere: a letter with nothing to type into goes to the message bar.
		if (
			singleKeys.on &&
			!typing &&
			e.key.length === 1 &&
			e.key !== ' ' &&
			!e.ctrlKey &&
			!e.metaKey &&
			!e.altKey &&
			!t?.closest('button, a, summary, [role="button"], [role="menuitem"], [role="tab"]') &&
			!document.querySelector(OVERLAY)
		) {
			document.querySelector<HTMLTextAreaElement>('[data-tour="chat-composer"] textarea')?.focus();
		}
	}

	// F6 and Shift+F6 move between the parts of Chat: the room list, the messages, the message bar
	// and the people. Each part is one Tab stop moved through with the arrow keys (chat-keys.ts).
	const showing = (el: HTMLElement | null) => (el && el.getClientRects().length ? el : null);
	function regionTarget(r: Region): HTMLElement | null {
		const q = (s: string) => document.querySelector<HTMLElement>(s);
		if (r === 'rail')
			return (
				showing(q('[data-chat-region="rail"] [tabindex="0"]')) ??
				showing(q('[data-chat-region="rail"] a.item'))
			);
		if (r === 'messages') return showing(q('[data-chat-region="messages"] li[tabindex="0"]'));
		if (r === 'composer') return showing(q('[data-tour="chat-composer"] textarea'));
		return (
			showing(q('[data-chat-region="members"] button.person[tabindex="0"]')) ??
			showing(q('[data-chat-region="members"] button.person'))
		);
	}
	function regionOf(el: Element | null): Region | null {
		if (el?.closest('[data-tour="chat-composer"]')) return 'composer';
		const r = el?.closest('[data-chat-region]')?.getAttribute('data-chat-region') ?? null;
		return (REGIONS as readonly string[]).includes(r ?? '') ? (r as Region) : null;
	}
	function moveRegion(dir: 1 | -1) {
		const here = regionOf(document.activeElement);
		const available = REGIONS.filter((r) => regionTarget(r));
		const to = nextRegion(here, dir, available);
		if (to) regionTarget(to)?.focus();
	}

	function key(e: KeyboardEvent) {
		if (e.key === 'F6' && !e.altKey && !e.ctrlKey && !e.metaKey) {
			e.preventDefault();
			moveRegion(e.shiftKey ? -1 : 1);
			return;
		}
		if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
			e.preventDefault();
			stepRoom(e.key === 'ArrowDown' ? 1 : -1, e.shiftKey);
			return;
		}
		if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key === '/') {
			e.preventDefault();
			keysOpen = true;
			return;
		}
		// Ctrl+F in a room opens the room's search panel instead of the browser's find bar; anywhere
		// else in Chat (the room list, Mentions) the browser keeps its own.
		if (
			(e.ctrlKey || e.metaKey) &&
			!e.altKey &&
			!e.shiftKey &&
			e.key.toLowerCase() === 'f' &&
			page.params.room
		) {
			e.preventDefault();
			chatSearch.show();
			return;
		}
		if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
			e.preventDefault();
			e.stopImmediatePropagation();
			jumpOpen = true;
			return;
		}
		// "?" outside a field shows the keys (Settings, Keybinds has the same list).
		const t = e.target as HTMLElement | null;
		const typing = !!t?.closest('input, textarea, select, [contenteditable="true"]');
		if (singleKeys.on && e.key === '?' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
			e.preventDefault();
			keysOpen = true;
		}
	}

	// Instant room switching (docs/REFERENCE.md "Team chat"; src/lib/chat-instant.ts): a room is got
	// ready before it is asked for, so a click finds it in the tab's memory. Warming is the same GET
	// the room makes when it opens; it never marks anything read.
	//   - a pointer over, a finger on or the keyboard focus on any of Chat's own room links;
	//   - once Chat is open, every room in the list (the ones with something new, then by when they
	//     were last spoken in), one after another (`warmDelay`), and again every so often before the copies grow old; in between, any
	//     room whose unread count changes. A connection that asks to save data gets only a few.
	//     Only the room itself: its people and pins wait for the pointer.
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
		const all = [...rooms, ...(directs ?? [])].map((r) => ({
			id: r.id,
			unread: r.unread,
			lastAt: r.lastAt
		}));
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
				warmTimers.push(setTimeout(() => void roomMemory?.warm(id), lead + warmDelay(i)));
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

<svelte:window onkeydowncapture={key} onkeydown={late} />
<svelte:head><title>Chat</title></svelte:head>

<div
	class="chat"
	class:index={isIndex}
	class:bar={!!connection.bar}
	data-chat-density={prefs.density}
	data-chat-avatars={prefs.avatars ? 'on' : 'off'}
	data-chat-spacing={prefs.spacing}
	use:fill
	use:warmLinks
>
	<ConnectionBar />
	<aside class="side" data-chat-region="rail">
		<RoomRail {rooms} {mayCreate} {mayAsk} {directs} onjump={() => (jumpOpen = true)} />
	</aside>
	<div class="main">
		{#if voiceRooms && !ownBar}<div class="vphone"><VoiceBar compact /></div>{/if}
		{@render children()}
	</div>
</div>

<JumpTo bind:open={jumpOpen} {rooms} {directs} {visited} current={page.params.room ?? null} />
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
		.chat.bar {
			grid-template-rows: auto minmax(0, 1fr);
		}
		.side {
			border-inline-end: 1px solid var(--ln); /* raw-ok: a hairline between the rail and the room */
		}
	}
</style>
