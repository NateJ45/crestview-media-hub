<script lang="ts">
	// One room: a header bar (# name | who can read it; Pins, People, Search and, for those who may
	// manage the room, a ••• menu), the messages as rows, the field, and one right column: the
	// thread when a message's thread is open (`?thread=<id>`), else the people in the room
	// (shown by default from 1280px, a sheet below that). A name opens that person's card. Messages come from the
	// hub's JSON door; the socket only nudges, the 20 second poll covers a dropped one. Marking a
	// room read refreshes the rail's counts at most every 10 seconds (in `Feed.markRead`).
	import { extrasUrls } from '#lib/chat-extras.js';
	import { roomExtras } from '#lib/chat-instant-client.js';
	import { onDestroy, onMount, untrack } from 'svelte';
	import { page } from '$app/state';
	import { goto, invalidate, replaceState } from '$app/navigation';
	import { deserialize } from '$app/forms';
	import { Feed } from '#lib/chat-client.svelte.js';
	import { clock, headStamp, roomSem, toneOf, type RoomItem, coarsePointer } from '#lib/chat-ui.js';
	import {
		LEVELS,
		LEVEL_WORDS,
		MUTES,
		muted,
		muteUntil,
		plainWords,
		type Level
	} from '#lib/chat-prefs.js';
	import { readAll, savePrefs, saveRoomPlace, saveRoomPref } from '#lib/chat-me.js';
	import { rise } from '#lib/motion.js';
	import Icon from '../Icon.svelte';
	import PrayerBand from '../faith/PrayerBand.svelte';
	import { hubRoomId } from '#lib/chat-hub.js';
	import { officeAtNow } from '#lib/faith/pray-now.js';
	import type { ChatMessage } from '#lib/chat.js';
	import { promptDraft } from '#lib/chat.js';
	import IconButton from '../ui/IconButton.svelte';
	import Button from '../ui/Button.svelte';
	import Sheet from '../ui/Sheet.svelte';
	import Menu from '../ui/Menu.svelte';
	import ConfirmSheet from '../ui/ConfirmSheet.svelte';
	import MemberList from './MemberList.svelte';
	import TypingLine from './TypingLine.svelte';
	import ProfileCard from './ProfileCard.svelte';
	import Composer from './Composer.svelte';
	import MessageBody from './MessageBody.svelte';
	import MessageList from './MessageList.svelte';
	import PictureTile from './PictureTile.svelte';
	import ThreadPanel from './ThreadPanel.svelte';
	import WelcomeCard from './WelcomeCard.svelte';
	import RoomStart from './RoomStart.svelte';
	import CoverLines from './CoverLines.svelte';
	import CrewTicket from './CrewTicket.svelte';
	import CrewStatus from './CrewStatus.svelte';
	import HubStrip from './HubStrip.svelte';
	import ChatSearchPanel from './ChatSearchPanel.svelte';
	import { chatSearch } from '#lib/chat-search.svelte.js';
	import ChatAiPanel from './ChatAiPanel.svelte';
	import VoiceJoin from './VoiceJoin.svelte';
	import VoiceBar from './VoiceBar.svelte';
	import { voice } from '#lib/voice-client.svelte.js';
	import RoomEdit from './RoomEdit.svelte';
	import { presence } from '#lib/chat-presence.svelte.js';
	import { startDm } from '#lib/chat-dm.js';
	import type { MemberGroup } from './MemberList.svelte';
	import type { GameCard, RoleChip } from '#lib/chat-roles.js';
	import type { ComponentProps } from 'svelte';
	import type { CtxSpec } from '../ui/context-menu.svelte.js';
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
		/** Build A1: the person's unsent words in this room (D1), put back into the bar. */
		draft?: string;
		/** Build B: their own level and mute for this room, and the default that applies. */
		notify?: { level: Level | null; muteUntil: string | null; defaultLevel: Level };
		/** Step 5: this person may attach pictures here. */
		pictures?: boolean;
		/** Step 5: a leader who may move a picture to the media library. */
		moveToLibrary?: boolean;
		/** The topic line, and who may change it or the room's name. */
		topic?: string;
		mayTopic?: boolean;
		mayRename?: boolean;
		/** A direct message: the other people (opaque ids) and whether it is a named group. */
		dm?: {
			group: boolean;
			named: boolean;
			people: { pid: string; name: string; first: string }[];
		} | null;
	}

	type Crew = {
		ticket: CrewTicketInfo;
		/** The Sunday status line (build E) and the OBS stream lamp for people who see the booth. */
		status: string;
		stream: ComponentProps<typeof CrewStatus>['stream'];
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
	/** The header's search: the hub search with this room already filtered (`in:`). */
	const searchHref = $derived.by(() => {
		const named = room.label.toLowerCase().replaceAll(' ', '-');
		const token = /^(team:|leaders$)/.test(room.id)
			? room.id.replace(/^team:/, '')
			: /^[a-z0-9_-]{1,40}$/.test(named)
				? named
				: room.id.toLowerCase();
		return /^[a-z0-9:_-]{1,40}$/.test(token)
			? `/search?q=${encodeURIComponent(`in:${token}`)}`
			: '/search';
	});
	// #devotions carries the office the church clock is in under its header (the same band as
	// home), one tap into it. Worked out from the clock, nothing read or stored.
	const devotions = $derived(room.id === hubRoomId('devotions') ? officeAtNow(new Date()) : null);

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
	let hub = $state<ReturnType<typeof HubStrip>>();
	/** Build C: words starting with "/" are a Hub command, answered to this person only. */
	async function sendOrCommand(body: string, ref: number | null) {
		if (body.trim().startsWith('/') && hub && (await hub.command(body)))
			return { ok: true as const };
		return feed.send(body, null, ref);
	}
	// The AI helpers (docs/REFERENCE.md "AI helpers"): only when the hub offers them, never in a direct
	// message or the live sheet. Every one runs because this person pressed it.
	let ai = $state<ReturnType<typeof ChatAiPanel>>();
	const aiOn = $derived(!!page.data.chatAi && !room.dm && !embedded);
	/** "@Hub question" asks the hub instead of posting; anything else is a normal message. */
	function hubAsk(body: string) {
		const m = aiOn ? /^@hub\b[\s,:]*([\s\S]*)$/i.exec(body.trim()) : null;
		if (!m) return null;
		void ai?.ask(m[1]);
		return Promise.resolve({ ok: true as const });
	}
	function aiItems(m: ChatMessage) {
		const items: { label: string; onselect: () => void }[] = [];
		if (m.state !== 'shown') return items;
		if (sunday)
			items.push({ label: 'Find a panic card (AI)', onselect: () => void ai?.findPanic(m.id) });
		if (page.data.chatAi?.draft)
			items.push({
				label: 'Make a guide draft (AI)',
				onselect: () => void ai?.makeGuide(room.id.startsWith('thread:') ? null : (m.root ?? m.id))
			});
		return items;
	}
	let pinsOpen = $state(false);
	// Pins, people and cards start from the tab's last copy for this room (chat-extras.ts), so
	// the room paints whole; each is then asked for again.
	const extraUrls = untrack(() => extrasUrls(room.id));
	let pins = $state<ChatMessage[]>(
		roomExtras?.peek<{ pins: ChatMessage[] }>(extraUrls.pins)?.pins ?? []
	);

	onMount(() => {
		if (owned) feed.start(page.data.realtimeUrl as string | undefined);
		else void feed.load();
	});
	onDestroy(() => owned && feed.stop());

	// Every load marks the room read (the server moves it forward only).
	$effect(() => {
		feed.readAtEnd =
			(page.data.chatMe as { prefs?: { readWhen?: string } } | undefined)?.prefs?.readWhen ===
			'end';
	});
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

	// One drop overlay for the whole room: a file dragged anywhere over it is added to the bar.
	let dropping = $state(false);
	let dragDepth = 0;
	const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');
	function dragIn(e: DragEvent) {
		if (!hasFiles(e) || !composer?.acceptsFiles()) return;
		e.preventDefault();
		dragDepth++;
		dropping = true;
	}
	function dragOver(e: DragEvent) {
		if (!hasFiles(e) || !composer?.acceptsFiles()) return;
		e.preventDefault();
	}
	function dragOut(e: DragEvent) {
		if (!hasFiles(e)) return;
		dragDepth = Math.max(0, dragDepth - 1);
		if (!dragDepth) dropping = false;
	}
	function dropIn(e: DragEvent) {
		dragDepth = 0;
		dropping = false;
		const list = [...(e.dataTransfer?.files ?? [])];
		if (!list.length || !composer?.acceptsFiles()) return;
		e.preventDefault();
		composer.takeFiles(list);
	}

	// The people who can read this room, from /my/chat/people (the team directory, grouped Leaders
	// first, then each team). Until that answers (or offline), the first names already seen here.
	const people = $derived(
		[...new Set([...(me ? [me] : []), ...names])].sort((a, b) => a.localeCompare(b))
	);
	type PeopleReply = {
		groups: {
			key: string;
			label: string;
			people: {
				pid: string;
				name: string;
				chip: string;
				chips?: RoleChip[];
				tone?: string | null;
				status?: string;
			}[];
		}[];
		presence: Record<string, string>;
	};
	let served = $state<MemberGroup[] | null>(
		roomExtras?.peek<PeopleReply>(extraUrls.people)?.groups ?? null
	);
	async function loadPeople() {
		try {
			const d = roomExtras ? await roomExtras.load<PeopleReply>(extraUrls.people) : null;
			if (!d) return;
			presence.merge(d.presence);
			served = d.groups;
			void loadCards(d.groups.flatMap((g) => g.people.map((p) => p.pid)));
		} catch {
			// Offline: the names already seen stay.
		}
	}
	// Level and up to three badges beside each name, in chunks of twelve (derived, never ranked).
	let cards = $state<Record<string, GameCard>>(roomExtras?.cards<GameCard>() ?? {});
	async function loadCards(pids: string[]) {
		if (!roomExtras) return;
		await roomExtras.ensureCards(pids);
		cards = roomExtras.cards<GameCard>();
	}
	onMount(() => {
		if (embedded) return;
		presence.room = room.id;
		void loadPeople();
		return () => {
			if (presence.room === room.id) presence.room = null;
		};
	});
	const groups = $derived<MemberGroup[]>(
		served
			? served.map((g) => ({
					...g,
					people: g.people.map((p) => ({
						...p,
						presence: presence.of(p.pid),
						badges: p.pid ? cards[p.pid]?.badges : undefined
					}))
				}))
			: [{ key: 'here', label: 'In this room', people: people.map((name) => ({ name })) }]
	);
	// The bar's `@` list: everyone who can read this room, and who wrote here lately (newest first).
	const suggestPeople = $derived(
		groups
			.flatMap((g) => g.people)
			.filter((p) => !!p.name)
			.map((p) => ({ name: p.name, pid: p.pid, chip: p.chip, presence: p.presence }))
	);
	const recentWriters = $derived([
		...new Set(
			feed.messages
				.slice()
				.reverse()
				.map((m) => m.who)
		)
	]);

	// Direct messages: on while chatDirect is on and this person may have them (the layout says).
	// A room with a voice call keeps Join voice in the bar's voice slot; any other room records
	// voice messages there instead (build A2).
	const voiceRoom = $derived(
		!!(page.data.voice as { rooms?: string[] } | null | undefined)?.rooms?.includes(room.id)
	);
	const dmOn = $derived(Array.isArray((page.data.chatRooms as { dms?: unknown } | undefined)?.dms));
	let dmProblem = $state('');
	async function message(pid: string) {
		dmProblem = (await startDm([pid])) ?? '';
	}
	// "3 online" under the name on a phone: the people this room shows, by their presence word.
	const online = $derived(
		groups.reduce((n, g) => n + g.people.filter((p) => p.presence === 'online').length, 0)
	);
	// The people column's open or closed state is the person's saved choice (prefs.membersOpen).
	let membersNow = $state<boolean | null>(null);
	const membersOpen = $derived(
		membersNow ??
			(page.data.chatMe as { prefs?: { membersOpen?: boolean } } | undefined)?.prefs?.membersOpen ??
			true
	);
	let membersSheet = $state(false);
	let wide = $state(false);
	onMount(() => {
		const q = window.matchMedia('(min-width: 1280px)');
		const set = () => {
			wide = q.matches;
		};
		set();
		q.addEventListener('change', set);
		return () => q.removeEventListener('change', set);
	});
	function toggleMembers() {
		if (wide) {
			membersNow = !membersOpen;
			void savePrefs({ membersOpen: membersNow });
		} else membersSheet = true;
	}
	let card = $state('');
	let cardPid = $state('');
	let cardOpen = $state(false);
	function openCard(name: string, _anchor?: HTMLElement, pid?: string) {
		membersSheet = false;
		card = name;
		cardPid = pid ?? '';
		cardOpen = true;
	}
	const myPid = $derived(String((page.data.chatMe as { pid?: string } | undefined)?.pid ?? ''));
	// Right-click on a person (their name or picture in the thread, their row in the member
	// list): the profile card's own actions, no more (DESIGN.md "Context menus").
	function personMenu(name: string, pid: string | undefined, el: HTMLElement): CtxSpec {
		const self = pid ? pid === myPid : name === me;
		return {
			label: name,
			groups: [
				[
					{ label: 'View profile', icon: 'user', onselect: () => openCard(name, el, pid) },
					feed.mayPost &&
						!self && {
							label: 'Mention',
							icon: 'megaphone',
							onselect: () => composer?.append(`@${name} `)
						},
					dmOn && !!pid && !self && { label: 'Message', icon: 'chat', onselect: () => message(pid) }
				]
			]
		};
	}

	// ---------- room settings (custom rooms, for those who may make rooms there) ----------

	const mayCreate = $derived(
		((page.data.chatRooms as { mayCreate?: string[] } | undefined)?.mayCreate ?? []) as string[]
	);
	const manageRoom = $derived(
		!embedded && room.kind === 'custom' && mayCreate.includes(room.team ?? 'everyone')
	);
	let edit = $state<'rename' | 'topic' | 'rename-dm' | null>(null);
	let editOpen = $state(false);
	function openEdit(what: 'rename' | 'topic' | 'rename-dm') {
		edit = what;
		editOpen = true;
	}
	let leaveOpen = $state(false);
	// The rail's own choices, here too so a finger finds them: pin this room to the top of your
	// list, and hide a direct message until someone writes in it.
	type Listed = { id: string; pinned?: boolean };
	const listedHere = $derived.by(() => {
		const l = page.data.chatRooms as { rooms?: Listed[]; dms?: Listed[] | null } | undefined;
		return [...(l?.rooms ?? []), ...(l?.dms ?? [])].find((r) => r.id === room.id);
	});
	async function placeHere(change: { pin?: boolean; hide?: boolean }) {
		if (!(await saveRoomPlace(room.id, change))) return;
		await invalidate('chat:rooms');
		if (change.hide) await goto('/my/chat/dm');
	}
	const settings = $derived(
		embedded
			? []
			: [
					...(aiOn ? [{ label: 'Catch me up (AI)', onselect: () => void ai?.catchUp() }] : []),
					...(aiOn && room.id.startsWith('thread:')
						? [{ label: 'Draft a brief (AI)', onselect: () => void ai?.makeBrief() }]
						: []),
					...(room.mayRename
						? [{ label: 'Rename this room', onselect: () => openEdit('rename') }]
						: []),
					...(room.mayTopic
						? [{ label: 'Edit the topic', onselect: () => openEdit('topic') }]
						: []),
					...(room.dm?.group
						? [{ label: 'Name this conversation', onselect: () => openEdit('rename-dm') }]
						: []),
					...(manageRoom ? [{ label: 'Chat settings', href: '/my/chat/settings/rooms' }] : []),
					...(listedHere
						? [
								{
									label: listedHere.pinned
										? 'Unpin from the top of my list'
										: 'Pin to the top of my list',
									onselect: () => void placeHere({ pin: !listedHere.pinned })
								}
							]
						: []),
					...(room.dm
						? [
								{ label: 'Hide conversation', onselect: () => void placeHere({ hide: true }) },
								{ label: 'Leave conversation', onselect: () => (leaveOpen = true), danger: true }
							]
						: []),
					...(manageRoom
						? [{ label: 'Archive this room', onselect: () => (archiveOpen = true), danger: true }]
						: [])
				]
	);
	// The bell: what reaches this person from this room (All, Highlights, Mentions and replies,
	// Nothing) and a mute. Their own choice, kept in D1; never changes what the room shows.
	// svelte-ignore state_referenced_locally
	let nLevel = $state<Level | null>(room.notify?.level ?? null);
	// svelte-ignore state_referenced_locally
	let nMute = $state<string | null>(room.notify?.muteUntil ?? null);
	const nEffective = $derived<Level>(nLevel ?? room.notify?.defaultLevel ?? 'mentions');
	const isMuted = $derived(muted(nMute));
	async function chooseLevel(l: Level | null) {
		const before = nLevel;
		nLevel = l;
		if (!(await saveRoomPref(room.id, { level: l }))) nLevel = before;
	}
	async function chooseMute(choice: string) {
		const before = nMute;
		nMute = muteUntil(choice) ?? null;
		if (!(await saveRoomPref(room.id, { mute: choice }))) nMute = before;
	}
	const bellItems = $derived([
		...LEVELS.map((l) => ({
			label: LEVEL_WORDS[l],
			selected: nEffective === l,
			onselect: () => void chooseLevel(l)
		})),
		...(isMuted
			? [{ label: 'Unmute', selected: false, onselect: () => void chooseMute('off') }]
			: MUTES.map((m) => ({
					label: `Mute ${m.label.toLowerCase()}`,
					selected: false,
					onselect: () => void chooseMute(m.value)
				})))
	]);

	// The unread bar: how many were waiting when the room opened, a jump to the first, and mark all
	// read. Neutral words, never red. Rooms only (a thread or the live sheet shows none).
	let list = $state<ReturnType<typeof MessageList>>();
	let waiting = $state(0);
	let barDone = $state(false);
	$effect(() => {
		if (embedded || waiting || barDone || !feed.loaded) return;
		if (feed.unread > 0 && feed.openedAt !== null) waiting = feed.unread;
	});
	// "N new messages since 10:14": the time of the first message this person had not read, when
	// that message is in view. After "Mark unread from here" the bar comes back from that message.
	const sinceWords = $derived.by(() => {
		const from = feed.openedAt ?? Number.MAX_SAFE_INTEGER;
		const first = feed.messages.find((m) => m.id > from && !m.mine && m.state === 'shown');
		return first ? clock(first.at) : '';
	});
	let heldFor: number | null = null;
	$effect(() => {
		// "Mark unread from here" moved the marker back: show the bar again, from that message.
		if (feed.holdRead && feed.openedAt !== null && !embedded && feed.openedAt !== heldFor) {
			const from = feed.openedAt;
			heldFor = from;
			const n = feed.messages.filter((m) => m.id > from && !m.mine && m.state === 'shown').length;
			untrack(() => {
				waiting = n;
				barDone = n === 0;
			});
		}
	});
	// Posting here means the room has been read: the bar goes.
	const posted = <T,>(sent: T): T => {
		barDone = true;
		return sent;
	};
	// An empty direct message was just started: the cursor goes to the message box (not on a
	// phone, where that would throw the keyboard up).
	let focused = '';
	$effect(() => {
		if (!room.dm || !composer || !feed.loaded || feed.messages.length) return;
		if (focused === room.id || coarsePointer()) return;
		// After the picker sheet has closed and handed focus back, or it takes it again.
		const t = setTimeout(() => {
			focused = room.id;
			composer?.focus();
		}, 450);
		return () => clearTimeout(t);
	});
	function jumpUnread() {
		if (!list?.toFirstUnread()) barDone = true;
	}
	async function markAll() {
		barDone = true;
		if (await readAll()) await invalidate('chat:rooms');
	}
	async function leave() {
		const res = await fetch(`/my/chat/r/${encodeURIComponent(room.id)}?/leave`, {
			method: 'POST',
			body: new FormData(),
			headers: { 'x-sveltekit-action': 'true' }
		}).catch(() => null);
		leaveOpen = false;
		if (res) {
			await invalidate('chat:rooms');
			await goto('/my/chat/dm');
		}
	}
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
		room.kind === 'dm'
			? 'chat'
			: room.kind === 'sunday' || sunday
				? 'calendar'
				: room.kind === 'leaders' || room.kind === 'ask' || room.id.startsWith('ask:')
					? 'lock'
					: 'hash'
	);

	// ---------- pins ----------

	async function loadPins() {
		try {
			const d = await roomExtras?.load<{ pins: ChatMessage[] }>(extraUrls.pins);
			if (d) pins = d.pins;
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
	// Unpin asks first, with the words in view; Shift+click skips the question.
	let unpinning = $state<ChatMessage | null>(null);
	let unpinOpen = $state(false);
	function askUnpin(m: ChatMessage, e: MouseEvent) {
		if (e.shiftKey) {
			void unpin(m.id);
			return;
		}
		unpinning = m;
		unpinOpen = true;
	}

	function jumpTo(id: number) {
		pinsOpen = false;
		// The list loads the page around an old pin first, then flashes it.
		void list?.reveal(id);
		const u = new URL(page.url.href);
		u.hash = `m${id}`;
		replaceState(u, {});
	}

	// ---------- threads ----------

	/** Reply (build A1): the bar names the person and the first words, the send carries the id. */
	function quote(m: ChatMessage, words?: string) {
		composer?.quote({
			id: m.id,
			who: m.who.split(' ')[0],
			words: (words ?? plainWords(m.body)).slice(0, 80),
			picture: !!m.picture
		});
	}
	/** The + sheet's Thread: send what is typed, then open that message's thread. */
	async function sendThenThread(body: string) {
		const r = await feed.send(body);
		if (r.ok && r.id) openThread(r.id);
	}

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
			<div class="ttl">
				<h1>
					<button
						type="button"
						class="nm tap-hit"
						aria-haspopup="dialog"
						onclick={() => (membersSheet = true)}
					>
						<span class="nt">{heading}</span>
						<span class="chev" aria-hidden="true"><Icon name="chevron" size={14} /></span>
						<span class="visually-hidden">, room info</span>
					</button>
				</h1>
				{#if served}
					<p class="online">
						<span class="odot" class:none={!online} aria-hidden="true"></span>{online} online
					</p>
				{/if}
			</div>
			<span class="bar" aria-hidden="true"></span>
			<p class="topic">
				{#if room.topic}<span class="own">{room.topic}</span><span aria-hidden="true">
						·
					</span>{/if}{room.seenBy}
			</p>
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
				{#if room.notify && !embedded}
					<span class="bellwrap" data-tour="chat-bell">
						<Menu
							icon="bell"
							label={isMuted
								? 'Notifications for this room, muted'
								: `Notifications for this room: ${LEVEL_WORDS[nEffective]}`}
							items={bellItems}
						/>
					</span>
				{/if}
				<span class="pplbtn">
					<IconButton
						icon="team"
						label={membersOpen && wide ? 'Hide people' : 'Show people'}
						aria-pressed={wide ? membersOpen : undefined}
						onclick={toggleMembers}
					/>
				</span>
				<IconButton icon="search" label="Search this room" href={searchHref} />
				{#if settings.length}
					<Menu
						icon="more"
						label={room.dm ? 'Conversation settings' : 'Room settings'}
						items={settings}
					/>
				{/if}
			</div>
		</header>
	{/if}

	<div class="panes">
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div
			class="main"
			ondragenter={dragIn}
			ondragover={dragOver}
			ondragleave={dragOut}
			ondrop={dropIn}
		>
			{#if dropping}
				<div class="dropveil" aria-hidden="true" in:rise>
					<p>Drop to add to {room.dm ? room.label : `#${room.label}`}</p>
				</div>
			{/if}
			{#if feed.gone}
				<p class="closed">This room is not available.</p>
			{:else}
				{#if sunday && !embedded}
					<div class="crew">
						<CrewTicket ticket={sunday.ticket} />
						<CrewStatus status={sunday.status} stream={sunday.stream} />
						<CoverLines lines={sunday.lines} findCover={sunday.findCover} />
					</div>
				{/if}
				{#if devotions && !embedded}
					<div class="devotions" data-tour="chat-devotions">
						<PrayerBand view={devotions} slim />
					</div>
				{/if}
				{#if !embedded}
					<HubStrip
						bind:this={hub}
						room={room.id}
						label={room.label}
						onchange={() => void feed.load()}
						onscheduled={() => composer?.fill('')}
					/>
				{/if}
				{#if waiting > 0 && !barDone && !embedded}
					<div class="unreadbar" role="status">
						<span class="uw">
							{waiting} new {waiting === 1 ? 'message' : 'messages'}
							{sinceWords ? `since ${sinceWords}` : 'since you were last here'}
						</span>
						<button type="button" onclick={jumpUnread}>Jump to first unread</button>
						<button type="button" onclick={() => void markAll()}>Mark all as read</button>
					</div>
				{/if}
				<MessageList
					bind:this={list}
					{feed}
					readUpTo={feed.openedAt ?? Number.MAX_SAFE_INTEGER}
					{highlight}
					label="{room.label} messages"
					onreply={embedded ? undefined : openThread}
					onquote={feed.mayPost ? quote : undefined}
					canJumpDate={!embedded}
					moveToLibrary={room.moveToLibrary}
					onedit={(body) => composer?.fill(body)}
					extra={aiOn ? aiItems : undefined}
					onperson={embedded ? undefined : openCard}
					personmenu={embedded ? undefined : personMenu}
					more={hub ? (m) => hub?.actionsFor(m) ?? [] : undefined}
				>
					{#snippet start()}
						<RoomStart
							label={room.dm ? room.label : `#${heading}`}
							sem={roomSem({ id: room.id, kind: room.kind ?? 'custom', team: room.team ?? null })}
							seenBy={room.seenBy}
							topic={room.topic}
							person={room.dm && !room.dm.group && room.dm.people[0] ? room.dm.people[0] : null}
							onperson={embedded ? undefined : openCard}
						/>
					{/snippet}
					{#snippet empty()}
						<WelcomeCard
							label={heading}
							direct={!!room.dm}
							sem={roomSem({ id: room.id, kind: room.kind ?? 'custom', team: room.team ?? null })}
							seenBy={room.seenBy}
							prompts={room.prompts}
							onprompt={mayPostFirst ? (words) => composer?.fill(promptDraft(words)) : undefined}
						/>
					{/snippet}
				</MessageList>
				<div class="dock" data-chat-dock>
					{#if !embedded && voice.room === room.id}
						<div class="vdock"><VoiceBar compact /></div>
					{/if}
					{#if !embedded && feed.mayPost}<TypingLine names={feed.typers} />{/if}
					{#if aiOn}<ChatAiPanel bind:this={ai} room={room.id} />{/if}
					{#if !embedded && hub && hub.scheduledList().length}
						{@const nextUp = hub.scheduledList()[0]}
						<p class="later-line" role="status">
							<Icon name="clock" size={14} />
							<span>
								Scheduled for {headStamp(
									nextUp.sendAt,
									new Date().toISOString()
								)}{hub.scheduledList().length > 1
									? `, and ${hub.scheduledList().length - 1} more`
									: ''}
							</span>
							<button type="button" onclick={() => hub?.openSchedule()}>See all</button>
							<button type="button" onclick={() => void hub?.cancelScheduled(nextUp.id)}>
								Cancel
							</button>
						</p>
					{/if}
					{#if feed.mayPost}
						{#snippet composerVoice()}
							<VoiceJoin variant="composer" room={room.id} label={heading} />
						{/snippet}
						<Composer
							bind:this={composer}
							onsend={(body, ref) => posted(hubAsk(body) ?? sendOrCommand(body, ref))}
							onpicture={room.pictures
								? (pic, caption, ref) => posted(feed.sendPicture(pic, caption, null, ref))
								: undefined}
							onthread={embedded ? undefined : sendThenThread}
							room={room.id}
							draft={room.draft ?? ''}
							onemoji={(e) => feed.recordEmoji(e)}
							placeholder={sunday
								? 'Message the crew'
								: room.id.startsWith('ask:')
									? 'Write to the leaders'
									: room.dm
										? `Message ${room.label}`
										: `Message #${room.label}`}
							{names}
							people={suggestPeople}
							recent={recentWriters}
							{me}
							mayRoom={feed.oversee}
							commands={!embedded}
							ownDrop={false}
							onedit={() => list?.editLast() ?? false}
							ontype={embedded ? undefined : (on) => (on ? feed.typing() : feed.stopTyping())}
							onlater={!embedded && feed.oversee ? (b) => hub?.openSchedule(b) : undefined}
							voice={embedded || !voiceRoom ? undefined : composerVoice}
							voiceNotes={!voiceRoom}
							onextra={(body, extra, words, ref) => posted(feed.sendWith(body, extra, words, ref))}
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
		{#if chatSearch.open && !embedded}
			<ChatSearchPanel
				room={room.id}
				roomLabel={room.label}
				onjump={(id) => void list?.reveal(id)}
				onclose={() => chatSearch.hide()}
			/>
		{:else if !threadId && !embedded && membersOpen && wide}
			<aside class="people" aria-label="People in this room" data-chat-region="members">
				<MemberList {groups} onperson={openCard} personmenu={personMenu} />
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
	title={heading}
	subtitle={room.topic || room.seenBy}
	side="right"
	size="tall"
	closeLabel="Close"
>
	<!-- Room info: pinned messages and the room's settings, then the people. -->
	{#if !embedded && (pins.length || room.pin || settings.length)}
		<ul class="info">
			{#if pins.length || room.pin}
				<li>
					<button
						type="button"
						onclick={() => {
							membersSheet = false;
							pinsOpen = true;
							void loadPins();
						}}
					>
						<Icon name="pushpin" size={18} />
						<span>Pinned messages{pins.length ? `, ${pins.length}` : ''}</span>
					</button>
				</li>
			{/if}
			{#each settings as s (s.label)}
				<li>
					{#if 'href' in s && s.href}
						<a href={s.href}><Icon name="sliders" size={18} /><span>{s.label}</span></a>
					{:else}
						<button
							type="button"
							onclick={() => {
								membersSheet = false;
								if ('onselect' in s) s.onselect?.();
							}}
						>
							<Icon name="cog" size={18} />
							<span>{s.label}</span>
						</button>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
	<MemberList {groups} onperson={openCard} personmenu={personMenu} />
</Sheet>

<ProfileCard
	bind:open={cardOpen}
	name={card}
	pid={cardPid}
	me={cardPid ? cardPid === myPid : card === me}
	place="In {heading}"
	presence={cardPid ? presence.of(cardPid) : null}
	onmention={feed.mayPost ? (n) => composer?.append(`@${n} `) : undefined}
	onmessage={dmOn ? message : undefined}
/>
{#if dmProblem}<p class="visually-hidden" role="status">{dmProblem}</p>{/if}

{#if edit}
	<RoomEdit
		bind:open={editOpen}
		room={room.id}
		what={edit}
		value={edit === 'topic'
			? (room.topic ?? '')
			: edit === 'rename-dm' && !room.dm?.named
				? ''
				: room.label}
	/>
{/if}
{#if room.dm}
	<ConfirmSheet
		bind:open={leaveOpen}
		title="Leave this conversation?"
		confirmLabel="Leave conversation"
		onconfirm={leave}
	>
		<p>It leaves your list. The messages stay for the others. Start it again any time.</p>
	</ConfirmSheet>
{/if}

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

<ConfirmSheet
	bind:open={unpinOpen}
	title="Unpin this message?"
	confirmLabel="Unpin"
	onconfirm={() => {
		const m = unpinning;
		unpinOpen = false;
		if (m) void unpin(m.id);
	}}
>
	{#if unpinning}
		<blockquote class="pin-words">{unpinning.body.slice(0, 280)}</blockquote>
	{/if}
	<p>It stays in the room; it just leaves the pins. Hold Shift to skip this question.</p>
</ConfirmSheet>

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
						<Button variant="quiet" size="sm" onclick={() => jumpTo(m.id)}>Jump</Button>
						{#if room.pin}
							<Button variant="quiet" size="sm" onclick={(e) => askUnpin(m, e)}>Unpin</Button>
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
		min-height: calc(var(--s-12) + var(--s-2));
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
	.ttl {
		flex: none;
		display: grid;
		max-width: 50%;
		min-width: 0;
	}
	h1 {
		min-width: 0;
		margin: 0;
		overflow: hidden;
		font-size: var(--t-lg);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-head);
		line-height: var(--lh-head);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.nm {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		max-width: 100%;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
	.nt {
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.chev,
	.online {
		display: none;
	}
	.chev {
		flex: none;
		color: var(--ink2);
	}
	.online {
		align-items: center;
		gap: var(--s-1h);
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	/* The online dot: the accent, as in the people column; hollow when nobody is. */
	.odot {
		width: var(--s-2);
		height: var(--s-2);
		border-radius: var(--r-pill);
		background: var(--acc);
	}
	.odot.none {
		background: none;
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--ink2);
	}
	.info {
		display: grid;
		gap: var(--s-h);
		margin: 0 0 var(--s-4);
		padding: 0 0 var(--s-3);
		border-bottom: 1px solid var(--ln); /* raw-ok: a hairline under the room's actions */
		list-style: none;
	}
	.info button,
	.info a {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		width: 100%;
		min-height: var(--tap);
		padding: 0 var(--s-2);
		border: 0;
		border-radius: var(--r-sm);
		background: none;
		color: var(--ink);
		font: inherit;
		font-size: var(--t-base);
		text-align: start;
		text-decoration: none;
		cursor: pointer;
	}
	.info button:hover,
	.info a:hover {
		background: var(--sf2);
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
	.topic .own {
		color: var(--ink);
	}
	.tools {
		flex: none;
		display: flex;
		align-items: center;
		gap: var(--s-h);
		margin-inline-start: auto;
	}
	.pplbtn {
		display: inline-flex;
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
		position: relative;
		flex: 1;
		min-width: 0;
		min-height: 0;
		display: flex;
		flex-direction: column;
	}
	/* One overlay over the message area while a file is dragged over the room. */
	.dropveil {
		position: absolute;
		inset: var(--s-2);
		z-index: var(--z-menu);
		display: grid;
		place-items: center;
		border-radius: var(--r-lg);
		background: color-mix(in srgb, var(--card) 88%, transparent);
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--acc);
		pointer-events: none;
	}
	.dropveil p {
		margin: 0;
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--accbg);
		color: var(--ink);
		font-size: var(--t-md);
		font-weight: var(--w-semi);
	}
	.crew {
		flex: none;
		padding-bottom: var(--s-3);
		border-bottom: 1px solid var(--ln); /* raw-ok: a hairline under the ticket and lines */
	}
	.devotions {
		flex: none;
		padding: var(--s-3) var(--s-3) 0;
	}
	/* The field docks at the foot, a soft fade above it so words slide under, not into, it. */
	.later-line {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		padding: var(--s-1) var(--s-3);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.later-line span {
		flex: 1;
		min-width: 0;
	}
	.later-line button {
		min-height: var(--s-8);
		padding: 0 var(--s-2);
		border: 0;
		border-radius: var(--r-sm);
		background: none;
		color: var(--acc);
		font: inherit;
		font-weight: var(--w-semi);
		cursor: pointer;
	}
	.later-line button:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
	}
	.dock {
		position: relative;
		flex: none;
		padding: var(--s-1) var(--s-4) var(--s-3);
	}
	/* A phone's voice bar sits over the composer pill in the room it belongs to (DESIGN.md "Voice rooms"). */
	.vdock {
		margin-bottom: var(--s-2);
		border-radius: var(--r-lg);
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
	.bellwrap {
		display: inline-flex;
	}
	.unreadbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-3);
		padding: var(--s-1) var(--s-4);
		border-bottom: 1px solid var(--ln); /* raw-ok: a hairline under the bar */
		background: var(--accbg);
		color: var(--ink);
		font-size: var(--t-sm);
	}
	.uw {
		flex: 1 1 auto;
		font-weight: var(--w-semi);
	}
	.unreadbar button {
		min-height: var(--s-10);
		padding: 0 var(--s-2);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--acc);
		font: inherit;
		font-weight: var(--w-semi);
		cursor: pointer;
	}
	.unreadbar button:hover {
		background: var(--sf2);
	}
	.unreadbar button:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: -2px; /* raw-ok: the ring sits inside the control */
	}
	@media (pointer: coarse) {
		.unreadbar button {
			min-height: var(--tap);
		}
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
	.pin-words {
		margin: 0 0 var(--s-3);
		padding: var(--s-2) var(--s-3);
		border-inline-start: var(--ring-w-3) solid var(--ln2);
		color: var(--ink2);
		overflow-wrap: anywhere;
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
		.ttl {
			flex: 1;
			max-width: none;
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
	/* A phone: "# name ›" over "3 online"; tapping the name opens room info (pins, settings,
	   people), so Pinned and People leave the tool row and Search stays. */
	@media (max-width: 1023.98px) {
		.ttl {
			flex: 1;
			max-width: none;
		}
		.chev {
			display: inline-flex;
		}
		.online {
			display: flex;
		}
		.bar,
		.topic,
		.pinbtn,
		.pplbtn {
			display: none;
		}
	}
</style>
