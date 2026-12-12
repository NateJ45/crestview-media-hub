<script lang="ts">
	// The messages of a room or a thread: runs by one writer, a day line, one "New" line, new ones
	// rise in, mine on the right. Each message has a hover and focus action pill (React, Reply in
	// thread, Pin, Take down, Hide, Report to the leaders); on a touch screen the pill is gone and a
	// visible More button in the run's foot, or a long press on the bubble, opens the same actions
	// in a Sheet with the quick reactions first. Reactions sit under the bubble, and a message with
	// replies has an "N replies" link. Everything is text and elements from `MessageBody`, never
	// {@html}. Report is on every shown message but the reader's own (step 4, `ReportSheet`).
	// Build A1: an inline reply carries a small line above it, joined by a curved connector, with
	// the answered person's first name and first words (or "Picture"); it jumps to the original.
	// "Reply" quotes a message into the field (`onquote`); "Reply in thread" still opens a thread.
	import { onDestroy, tick, untrack, type Snippet } from 'svelte';
	import { page } from '$app/state';
	import { announce, saveMessageMark } from '#lib/chat-me.js';
	import { prefersReducedMotion, rise } from '#lib/motion.js';
	import { QUICK_REACTIONS, STATE_WORDS, place, type ChatMessage } from '#lib/chat.js';
	import type { ChatPrefs } from '#lib/chat-prefs.js';
	import { clock, coarsePointer, fullTime, toneOf } from '#lib/chat-ui.js';
	import Skeleton from '../ui/Skeleton.svelte';
	import type { Feed } from '#lib/chat-client.svelte.js';
	import Icon from '../Icon.svelte';
	import Button from '../ui/Button.svelte';
	import IconButton from '../ui/IconButton.svelte';
	import Menu from '../ui/Menu.svelte';
	import Sheet from '../ui/Sheet.svelte';
	import ChatAvatar from './ChatAvatar.svelte';
	import EmojiGlyph from './EmojiGlyph.svelte';
	import EmojiPicker from './EmojiPicker.svelte';
	import MessageBody from './MessageBody.svelte';
	import Reactions from './Reactions.svelte';
	import ReportSheet from './ReportSheet.svelte';
	import PictureTile from './PictureTile.svelte';
	import MessageExtras from './MessageExtras.svelte';
	import PictureViewer from './PictureViewer.svelte';
	import { viewerPics } from '#lib/chat-ui.js';
	import { contextMenu, type CtxItem, type CtxSpec } from '../ui/context-menu.svelte.js';

	let {
		feed,
		readUpTo,
		rootId = null,
		idPrefix = 'm',
		highlight = null,
		onreply,
		onedit,
		onquote,
		empty,
		label = 'Messages',
		moveToLibrary = false,
		onperson,
		personmenu,
		more,
		extra
	}: {
		/** Right-click on a writer's name or picture: what can be done with that person. */
		personmenu?: (name: string, pid: string | undefined, el: HTMLElement) => CtxSpec | null;
		/** Build C: extra items for a message's More menu (edit, forward, shortcuts, Answered). */
		more?: (m: ChatMessage) => { label: string; onselect: () => void }[];
		/** More ••• menu items for a message (the AI helpers' "Find a panic card" and "Make a guide draft"). */
		extra?: (m: ChatMessage) => { label: string; onselect: () => void }[];
		/** A writer's name was pressed: their profile card (first name only). */
		onperson?: (name: string, anchor: HTMLElement, pid?: string) => void;
		/** Leaders who also upload to the library: the viewer offers "Move to the media library". */
		moveToLibrary?: boolean;
		feed: Feed;
		/** Messages after this id (not mine) get the "New" line; pass a huge number for none. */
		readUpTo: number;
		/** In a thread: the root message, followed by a count of replies. */
		rootId?: number | null;
		/** Prefix of each message's element id (`m12`), so a thread beside its room never repeats one. */
		idPrefix?: string;
		/** A message to scroll to and mark for a moment. */
		highlight?: number | null;
		/** Opens a thread (rooms only). */
		onreply?: (id: number) => void;
		/** An inline reply to this message (rooms only): the composer shows "Replying to ...". */
		onquote?: (m: ChatMessage) => void;
		/** A message the person chose to edit or that was refused: its words go back to the field. */
		onedit: (body: string) => void;
		empty?: Snippet;
		label?: string;
	} = $props();

	const placed = $derived(place(feed.messages, readUpTo, new Date().toISOString()));
	const pics = $derived(viewerPics(feed.messages));
	let viewer = $state<ReturnType<typeof PictureViewer>>();
	const replyCount = $derived(Math.max(0, feed.messages.length - 1));

	let list = $state<HTMLDivElement>();
	// Near the end: new messages keep the end in view, and the "Jump to the latest" button hides.
	let near = $state(true);
	let handled = false;
	let flash = $state<number | null>(null);
	let flashTimer: ReturnType<typeof setTimeout> | undefined;
	let note = $state('');
	let menu = $state<ChatMessage | null>(null);
	let menuOpen = $state(false);
	let pickerOpen = $state(false);
	let pickerFor = $state<number | null>(null);
	let pickerAnchor = $state<HTMLElement | null>(null);

	// Build B: the person's saved messages, the people they muted for themselves, and the colour a
	// writer's top role gives their name (all from the layout, never from the message).
	const mutedPids = $derived(new Set((page.data as { mutedPids?: string[] }).mutedPids ?? []));
	let savedSet = $state<Set<number>>(new Set());
	$effect.pre(() => {
		savedSet = new Set((page.data as { savedIds?: number[] }).savedIds ?? []);
	});
	let shownMuted = $state<Set<number>>(new Set());
	const folded = (m: ChatMessage) =>
		!!m.pid && mutedPids.has(m.pid) && !feed.oversee && !m.mine && !shownMuted.has(m.id);
	const roleTone = (pid?: string): string | undefined => {
		const t = pid
			? (page.data as { chatPeople?: Record<string, { tone?: string | null }> }).chatPeople?.[pid]
					?.tone
			: null;
		return t ? `var(--${t})` : undefined;
	};

	/** Scroll to the "New messages" line (the first message this person had not read). */
	export function toFirstUnread(): boolean {
		const el = document.getElementById(`${idPrefix}new`);
		if (!el) return false;
		near = false;
		el.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
		return true;
	}

	export function toEnd(smooth = false) {
		list?.scrollTo({ top: list.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
	}

	function onscroll() {
		if (list) near = list.scrollHeight - list.scrollTop - list.clientHeight < 96; // raw-ok: "near the end" in px, not a style
	}

	// The reply line, a second line of typing or a phone keyboard makes the list shorter: a reader
	// at the end stays at the end instead of losing the last message behind the bar.
	function keepEnd(el: HTMLElement) {
		if (typeof ResizeObserver === 'undefined') return;
		const seen = new ResizeObserver(() => {
			if (near) toEnd();
		});
		seen.observe(el);
		return { destroy: () => seen.disconnect() };
	}

	// The hover bar sits above its row; on the topmost row in view that is outside the list, so it
	// drops down far enough to be seen and pressed.
	function barInView(e: Event) {
		const row = (e.target as Element).closest<HTMLElement>('li.msg');
		const bar = row?.querySelector<HTMLElement>('.pill');
		if (!row || !bar || !list) return;
		const over =
			list.getBoundingClientRect().top - (row.getBoundingClientRect().top + bar.offsetTop);
		const was = parseFloat(row.style.getPropertyValue('--bar-drop')) || 0;
		row.style.setProperty('--bar-drop', `${Math.max(0, over + was)}px`);
	}

	// New messages keep the end in view if the reader is near it; a #m<id> link opens at that one.
	let lastHighlight: number | null = null;
	$effect(() => {
		if (highlight !== lastHighlight) {
			lastHighlight = highlight;
			handled = false;
		}
	});
	$effect(() => {
		void feed.messages;
		void feed.pending.length;
		void feed.loaded;
		void highlight;
		untrack(() => {
			void tick().then(() => {
				if (!handled && highlight && feed.loaded) {
					const el = document.getElementById(`${idPrefix}${highlight}`);
					if (el) {
						handled = true;
						near = false;
						el.scrollIntoView({ block: 'center' });
						flash = highlight;
						flashTimer = setTimeout(() => (flash = null), 2200);
						return;
					}
				}
				if (near) toEnd();
			});
		});
	});
	onDestroy(() => clearTimeout(flashTimer));

	// ---------- edit in place (Up in an empty bar, E on a message, Edit in the menu) ----------
	// The words become a small field right in the message: Enter saves, Esc cancels. Emptying it and
	// pressing Enter asks, once, to take the message down. Touch keeps the Edit sheet (HubStrip).
	let editing = $state<{ id: number; text: string; ask: boolean } | null>(null);
	let editField = $state<HTMLTextAreaElement>();
	let saving = $state(false);
	const enterNew = $derived(
		!!(page.data.chatMe as { prefs?: ChatPrefs } | undefined)?.prefs?.enterNewLine
	);
	const mayEdit = (m: ChatMessage) =>
		m.mine && m.state === 'shown' && !!m.body && !m.bot && !m.poll && !m.card;

	function startEdit(m: ChatMessage) {
		if (!mayEdit(m)) return;
		editing = { id: m.id, text: m.body, ask: false };
		void tick().then(() => {
			editField?.focus();
			editField?.setSelectionRange(m.body.length, m.body.length);
			document.getElementById(`${idPrefix}${m.id}`)?.scrollIntoView({ block: 'nearest' });
		});
	}
	/** Up arrow in an empty bar: your last message opens for editing. True when there was one. */
	export function editLast(): boolean {
		if (coarsePointer()) return false;
		const m = [...feed.messages].reverse().find(mayEdit);
		if (!m) return false;
		startEdit(m);
		return true;
	}
	function stopEdit() {
		editing = null;
		saving = false;
	}
	async function saveEdit() {
		const e = editing;
		if (!e || saving) return;
		const was = feed.messages.find((x) => x.id === e.id);
		const text = e.text.trim();
		if (!text) {
			if (!e.ask) {
				editing = { ...e, ask: true };
				return;
			}
			saving = true;
			const why = await feed.act('takedown', e.id);
			note = why ?? 'Taken down.';
			stopEdit();
			return;
		}
		if (text === was?.body) return stopEdit();
		saving = true;
		const why = await feed.edit(e.id, text);
		if (why) {
			saving = false;
			note = why;
			return;
		}
		stopEdit();
	}
	function editKey(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			e.preventDefault();
			e.stopPropagation();
			if (editing?.ask) editing = { ...editing, ask: false };
			else stopEdit();
			return;
		}
		if (e.key !== 'Enter' || e.isComposing) return;
		if (e.ctrlKey || e.metaKey || (!e.shiftKey && !enterNew && !coarsePointer())) {
			e.preventDefault();
			void saveEdit();
		}
	}

	// ---------- keys on a message ----------
	// On the focused message (or the one the pointer just moved over): E edit, R reply, T thread,
	// P pin, S save, + react, Delete take down (asks once), Ctrl+C copy. Up and Down move the focus
	// from message to message. A field, an open menu or a dialog gets its own keys instead.
	let cur = $state<number | null>(null);
	let hover: { id: number; at: number } | null = null;
	let pendingDown = $state<number | null>(null);
	const lastId = $derived(feed.messages.at(-1)?.id ?? null);
	const rowId = (li: Element | null) => {
		const m = li ? new RegExp(`^${idPrefix}(\\d+)$`).exec(li.id) : null;
		return m ? Number(m[1]) : null;
	};
	function keyTarget(): { m: ChatMessage; li: HTMLElement; focused: boolean } | null {
		const at = document.activeElement;
		const fli = at && list?.contains(at) ? (at.closest('li.msg') as HTMLElement | null) : null;
		let id = rowId(fli);
		let focused = id !== null;
		// A hover counts only while the pointer has just moved: a mouse resting there never steals keys.
		if (id === null && hover && Date.now() - hover.at < 1500) id = hover.id; // raw-ok: ms, not a style
		const m = id === null ? null : feed.messages.find((x) => x.id === id);
		const li = m ? document.getElementById(`${idPrefix}${m.id}`) : null;
		return m && li ? { m, li, focused } : null;
	}
	function messageKey(e: KeyboardEvent) {
		if (e.defaultPrevented || e.isComposing || e.altKey || !feed.loaded) return;
		const t = e.target as HTMLElement | null;
		if (
			t?.closest(
				'input, textarea, select, [contenteditable="true"], [role="menu"], [role="dialog"]'
			)
		)
			return;
		if (document.querySelector('dialog[open], [aria-modal="true"], [role="dialog"]')) return;
		if (e.key === 'Escape' && pendingDown !== null) {
			pendingDown = null;
			note = '';
			return;
		}
		const hit = keyTarget();
		if (!hit) return;
		const { m, li, focused } = hit;
		const ctrl = e.ctrlKey || e.metaKey;
		if (!ctrl && focused && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
			const all = [...(list?.querySelectorAll<HTMLElement>('li.msg') ?? [])];
			const next = all[all.indexOf(li) + (e.key === 'ArrowDown' ? 1 : -1)];
			if (next) {
				e.preventDefault();
				next.focus();
			}
			return;
		}
		if (ctrl) {
			if (e.key.toLowerCase() === 'c' && m.body && getSelection()?.isCollapsed !== false) {
				e.preventDefault();
				void copy(m);
			}
			return;
		}
		if (e.shiftKey && e.key.length === 1 && e.key !== '+') return;
		const k = e.key.toLowerCase();
		if (k === 'e' && mayEdit(m) && !coarsePointer()) startEdit(m);
		else if (k === 'r' && canQuote(m)) onquote?.(m);
		else if (k === 't' && canReply(m)) onreply?.(m.id);
		else if (k === 'p' && feed.pin && m.state === 'shown') void run(feed.setPin(m.id, !m.pinned));
		else if (k === 's' && m.state === 'shown') void toggleSaved(m);
		else if ((e.key === '+' || e.key === '=') && feed.react && m.state === 'shown')
			openPicker(m.id, li.querySelector<HTMLElement>('.bubble'));
		else if (e.key === 'Delete' && m.mine && m.state === 'shown') {
			if (pendingDown === m.id) {
				pendingDown = null;
				void run(feed.act('takedown', m.id));
			} else {
				pendingDown = m.id;
				note = 'Press Delete again to take this message down. Esc keeps it.';
			}
		} else return;
		e.preventDefault();
	}

	async function run(job: Promise<string | null>) {
		note = (await job) ?? '';
	}

	function toggle(id: number, emoji: string) {
		feed.recordEmoji(emoji);
		void run(feed.toggleReaction(id, emoji));
	}

	function openPicker(id: number, anchor: HTMLElement | null) {
		pickerFor = id;
		pickerAnchor = anchor;
		pickerOpen = true;
	}

	async function retry(key: number) {
		const r = await feed.retry(key);
		if (r && !r.ok && !r.keep) {
			note = r.message;
		}
	}

	// ---------- long press (touch) ----------

	let pressTimer: ReturnType<typeof setTimeout> | undefined;
	let pressAt = { x: 0, y: 0 };
	function pressStart(e: PointerEvent, m: ChatMessage) {
		if (e.pointerType !== 'touch' || !canAct(m)) return;
		pressAt = { x: e.clientX, y: e.clientY };
		clearTimeout(pressTimer);
		pressTimer = setTimeout(() => openMenu(m), 500); // raw-ok: the long-press delay in ms, not a style
	}
	function pressMove(e: PointerEvent) {
		if (Math.hypot(e.clientX - pressAt.x, e.clientY - pressAt.y) > 8) clearTimeout(pressTimer); // raw-ok: drag tolerance in px, not a style
	}
	const pressEnd = () => clearTimeout(pressTimer);

	function openMenu(m: ChatMessage) {
		menu = m;
		menuOpen = true;
	}

	let reporting = $state<ChatMessage | null>(null);
	let reportOpen = $state(false);
	function openReport(m: ChatMessage) {
		reporting = m;
		reportOpen = true;
	}

	// What can be done to one message. Anyone may report a shown message that is not their own.
	const canReport = (m: ChatMessage) => m.state === 'shown' && !m.mine;
	const canAct = (m: ChatMessage) =>
		m.state === 'shown'
			? feed.react || !!onreply || !!onquote || feed.pin || m.mine || feed.moderate || canReport(m)
			: feed.moderate && m.state === 'hidden';
	async function copy(m: ChatMessage) {
		try {
			await navigator.clipboard.writeText(m.body);
			note = 'Copied.';
		} catch {
			note = 'That could not be copied.';
		}
	}
	// A link to one message of a room: the room's own address and the `#m<id>` the room already
	// reads to bring a message into view. Only someone the room opens for can follow it.
	const linkable = (m: ChatMessage) =>
		idPrefix === 'm' && m.root == null && page.url.pathname.startsWith('/my/chat/r/');
	async function copyLink(m: ChatMessage) {
		try {
			await navigator.clipboard.writeText(`${page.url.origin}${page.url.pathname}#m${m.id}`);
			note = 'Link copied. It opens for people who can read this room.';
		} catch {
			note = 'That could not be copied.';
		}
	}
	// The ••• menu on a message: everything beyond react and reply, the danger ones last.
	function overflow(m: ChatMessage) {
		if (m.state !== 'shown') return [];
		const items: { label: string; onselect: () => void; danger?: boolean }[] = [];
		if (feed.pin)
			items.push({
				label: m.pinned ? 'Unpin' : 'Pin to the room',
				onselect: () => void run(feed.setPin(m.id, !m.pinned))
			});
		if (m.body) items.push({ label: 'Copy text', onselect: () => void copy(m) });
		if (linkable(m))
			items.push({ label: 'Copy link to message', onselect: () => void copyLink(m) });
		items.push({
			label: savedSet.has(m.id) ? 'Remove from saved' : 'Save message',
			onselect: () => void toggleSaved(m)
		});
		if (feed.pin && m.root == null)
			items.push({
				label: 'Mark as announcement',
				onselect: () =>
					void announce(m.id).then((why) => (note = why ?? 'Marked as an announcement.'))
			});
		if (more)
			items.push(
				...more(m).map((i) =>
					i.label === 'Edit' && !coarsePointer() ? { ...i, onselect: () => startEdit(m) } : i
				)
			);
		for (const x of extra?.(m) ?? []) items.push(x);
		if (canReport(m)) items.push({ label: 'Report to the leaders', onselect: () => openReport(m) });
		if (feed.moderate)
			items.push({ label: 'Hide', onselect: () => void run(feed.act('hide', m.id)), danger: true });
		if (m.mine)
			items.push({
				label: 'Take down',
				onselect: () => void run(feed.act('takedown', m.id)),
				danger: true
			});
		return items;
	}
	// Right-click on a message (DESIGN.md "Context menus"): the pill's actions and the ••• list
	// in one menu. Nothing here that the pill does not already offer; touch keeps its long press.
	const MENU_ICONS: Record<string, CtxItem['icon']> = {
		'Pin to the room': 'pushpin',
		Unpin: 'pushpin',
		'Copy text': 'copy',
		'Copy link to message': 'link',
		'Save message': 'star',
		'Remove from saved': 'star',
		'Mark as announcement': 'megaphone',
		'Report to the leaders': 'flag',
		Hide: 'eye-off',
		'Take down': 'trash',
		Edit: 'edit',
		'See earlier words': 'history',
		Forward: 'share-up',
		'Tag the question': 'question',
		'Make a to-do': 'check',
		'Report a fault': 'wrench',
		'Start a guide draft': 'book',
		'Add to the shoot board': 'camera'
	};
	function messageMenu(m: ChatMessage, el: HTMLElement): CtxSpec | null {
		if (m.state !== 'shown' || !canAct(m)) return null;
		const rest: CtxItem[] = overflow(m).map((i) => ({ ...i, icon: MENU_ICONS[i.label] }));
		const report = (i: CtxItem) => i.label === 'Report to the leaders';
		return {
			label: m.mine ? 'Your message' : `Message from ${m.who}`,
			groups: [
				[
					canQuote(m) && { label: 'Reply', icon: 'reply', onselect: () => onquote?.(m) },
					canReply(m) && {
						label: 'Reply in thread',
						icon: 'thread',
						onselect: () => onreply?.(m.id)
					},
					feed.react && {
						label: 'Add a reaction',
						icon: 'smile',
						onselect: () => openPicker(m.id, el.querySelector<HTMLElement>('.bubble'))
					}
				],
				rest.filter((i) => !report(i)),
				rest.filter(report)
			]
		};
	}
	async function toggleSaved(m: ChatMessage) {
		const on = !savedSet.has(m.id);
		const why = await saveMessageMark(m.id, on);
		if (why) {
			note = why;
			return;
		}
		savedSet = new Set(on ? [...savedSet, m.id] : [...savedSet].filter((i) => i !== m.id));
		note = on ? 'Saved. Find it under Saved messages.' : 'Taken off your saved messages.';
	}
	const canReply = (m: ChatMessage) => !!onreply && m.root == null && m.state === 'shown';
	const canQuote = (m: ChatMessage) => !!onquote && m.root == null && m.state === 'shown';

	/** The reply line was pressed: bring the original into view and mark it, if it is loaded. */
	function jumpTo(id: number) {
		const el = document.getElementById(`${idPrefix}${id}`);
		if (!el) {
			note = 'That message is further up the room.';
			return;
		}
		near = false;
		el.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
		clearTimeout(flashTimer);
		flash = id;
		flashTimer = setTimeout(() => (flash = null), 2200);
	}
</script>

<svelte:window onkeydown={messageKey} />

<div class="frame">
	<div
		class="scroll"
		bind:this={list}
		use:keepEnd
		{onscroll}
		onpointerover={barInView}
		onfocusin={barInView}
		role="presentation"
	>
		{#if !feed.loaded && !feed.gone}
			<div class="loading"><Skeleton variant="rows" lines={4} label="Loading messages" /></div>
		{/if}
		{#if feed.loaded && !feed.messages.length && !feed.pending.length}
			{@render empty?.()}
		{/if}
		<ol class="msgs" aria-live="polite" aria-label={label}>
			{#each placed as p (p.m.id)}
				{@const m = p.m}
				{@const starts = p.startsRun || !!m.ref}
				{#if p.day}
					<li class="day"><span>{p.day}</span></li>
				{/if}
				{#if p.isNew}
					<li class="new" id="{idPrefix}new" in:rise><span>New messages</span></li>
				{/if}
				{#if folded(m)}
					<li class="folded">
						<span>A message from someone you muted.</span>
						<button type="button" onclick={() => (shownMuted = new Set([...shownMuted, m.id]))}>
							Show it
						</button>
					</li>
				{/if}
				<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
				<li
					id="{idPrefix}{m.id}"
					in:rise
					class="msg"
					class:mine={m.mine}
					class:run={!starts}
					class:has-ref={!!m.ref}
					class:end={p.endsRun}
					class:quiet={m.state !== 'shown'}
					class:flash={flash === m.id}
					class:root={rootId === m.id}
					class:muted-away={folded(m)}
					tabindex={(cur ?? lastId) === m.id ? 0 : -1}
					onfocusin={() => (cur = m.id)}
					onpointermove={(e) => e.pointerType === 'mouse' && (hover = { id: m.id, at: Date.now() })}
					onpointerleave={() => hover?.id === m.id && (hover = null)}
				>
					{#if m.ref}
						{@const r = m.ref}
						<button
							type="button"
							class="ref"
							disabled={r.gone}
							onclick={() => jumpTo(r.id)}
							aria-label={r.gone
								? `Reply to ${r.who}. That message is no longer shown.`
								: `Reply to ${r.who}: ${r.words || 'Picture'}. Go to the message.`}
						>
							<span class="elbow" aria-hidden="true"></span>
							<span class="rw" data-hue={toneOf(r.who)}>{r.who}</span>
							{#if r.gone}
								<span class="rt gone-words">No longer shown</span>
							{:else}
								{#if r.picture}<Icon name="image" size={14} />{/if}
								<span class="rt">{r.words || 'Picture'}</span>
							{/if}
						</button>
					{/if}
					{#if starts}
						<span class="gutter" use:contextMenu={(el) => personmenu?.(m.who, m.pid, el)}>
							<ChatAvatar name={m.who} pid={m.pid} />
						</span>
					{:else}
						<time class="gutter hover-time" datetime={m.at} title={fullTime(m.at)}>
							{clock(m.at)}
						</time>
					{/if}
					<div class="col">
						{#if starts}
							<p class="meta">
								{#if onperson}
									<button
										type="button"
										class="who tap-hit"
										data-hue={toneOf(m.who)}
										style:color={roleTone(m.pid)}
										onclick={(e) => onperson(m.who, e.currentTarget, m.pid)}
										use:contextMenu={(el) => personmenu?.(m.who, m.pid, el)}
									>
										{m.who}
									</button>
								{:else}
									<span class="who" data-hue={toneOf(m.who)} style:color={roleTone(m.pid)}>
										{m.who}
									</span>
								{/if}
								{#if m.chip}<span class="chip">{m.chip}</span>{/if}
								{#if m.bot}<span class="chip">Hub line</span>{/if}
								{#if m.forum}
									<span class="chip">
										{m.forum.tag || 'Question'}{m.forum.answered ? ' · Answered' : ''}
									</span>
								{/if}
								<time datetime={m.at} title={fullTime(m.at)}>{clock(m.at)}</time>
							</p>
						{/if}
						<div class="wrap" use:contextMenu={{ items: (el) => messageMenu(m, el), touch: false }}>
							<div
								class="bubble"
								class:pic={!!m.picture && m.state === 'shown'}
								role="presentation"
								onpointerdown={(e) => pressStart(e, m)}
								onpointermove={pressMove}
								onpointerup={pressEnd}
								onpointercancel={pressEnd}
								oncontextmenu={(e) => coarsePointer() && e.preventDefault()}
							>
								{#if m.state !== 'shown' && !m.record}
									<p class="gone">{STATE_WORDS[m.state]}</p>
								{:else}
									{#if m.record}
										<p class="gone mark">
											{STATE_WORDS[m.state as 'down' | 'hidden']}. Leaders can still read it.
										</p>
									{/if}
									{#if m.pinned}
										<span class="pinned"><Icon name="pushpin" size={12} /> Pinned</span>
									{/if}
									{#if editing?.id === m.id}
										<div class="editor">
											<textarea
												bind:this={editField}
												bind:value={editing.text}
												rows="1"
												aria-label="Edit your message"
												aria-describedby="{idPrefix}{m.id}-eh"
												onkeydown={editKey}
												disabled={saving}></textarea>
											<p class="edit-hint" id="{idPrefix}{m.id}-eh">
												{editing.ask
													? 'This takes the message down. Enter to confirm, Esc to go back.'
													: 'Enter to save, Esc to cancel'}
											</p>
											<div class="edit-btns">
												<button type="button" class="eb" onclick={stopEdit}>Cancel</button>
												<button
													type="button"
													class="eb on"
													disabled={saving}
													onclick={() => void saveEdit()}
												>
													{editing.ask ? 'Take down' : 'Save'}
												</button>
											</div>
										</div>
									{:else if m.body}<MessageBody body={m.body} me={feed.me} />{/if}
									{#if m.edited}<span class="edited">(edited)</span>{/if}
									{#if m.bot?.href}<a class="botlink" href={m.bot.href}>Open</a>{/if}
									{#if m.picture}
										{@const pic = m.picture}
										<PictureTile picture={pic} onopen={(el) => viewer?.open(pic.id, el)} />
									{/if}
									<MessageExtras {m} {feed} onopen={(id, el) => viewer?.open(id, el)} />
								{/if}
							</div>
							{#if canAct(m)}
								<div class="pill" role="toolbar" aria-label="Message actions">
									{#if m.state === 'shown'}
										{#if feed.react}
											<span class="quickrow">
												{#each QUICK_REACTIONS.slice(0, 3) as q (q)}
													<button
														type="button"
														class="qr"
														aria-label="React with {q}"
														onclick={() => toggle(m.id, q)}
													>
														<EmojiGlyph value={q} />
													</button>
												{/each}
											</span>
											<IconButton
												icon="smile"
												label="More reactions"
												onclick={(e) => openPicker(m.id, e.currentTarget)}
											/>
											<span class="sep" aria-hidden="true"></span>
										{/if}
										{#if canQuote(m)}
											<IconButton icon="reply" label="Reply" onclick={() => onquote?.(m)} />
										{/if}
										{#if canReply(m)}
											<IconButton
												icon="thread"
												label="Reply in thread"
												onclick={() => onreply?.(m.id)}
											/>
										{/if}
										{#if overflow(m).length}
											<Menu icon="more" label="More actions" items={overflow(m)} />
										{/if}
									{:else}
										<IconButton
											icon="check"
											label="Show again"
											onclick={() => run(feed.act('unhide', m.id))}
										/>
									{/if}
								</div>
							{/if}
						</div>
						{#if m.state === 'shown' && (m.reactions?.length ?? 0) > 0}
							<Reactions
								reactions={m.reactions ?? []}
								canReact={feed.react}
								ontoggle={(e) => toggle(m.id, e)}
								onadd={(el) => openPicker(m.id, el)}
							/>
						{/if}
						{#if canReply(m) && (m.replies ?? 0) > 0}
							<button type="button" class="replies" onclick={() => onreply?.(m.id)}>
								<Icon name="chat" size={14} />
								<span class="rn">{m.replies} {m.replies === 1 ? 'reply' : 'replies'}</span>
								{#if m.lastReplyAt}<span class="last">Last reply {clock(m.lastReplyAt)}</span>{/if}
								<span class="go" aria-hidden="true"><Icon name="chevron" size={14} /></span>
							</button>
						{/if}
						{#if p.endsRun && canAct(m)}
							<!-- Touch: the run's actions, also by a long press on any message. -->
							<div class="foot">
								<IconButton icon="more" label="More" onclick={() => openMenu(m)} />
							</div>
						{/if}
					</div>
				</li>
				{#if rootId && m.id === rootId}
					<li class="count">
						<span>
							{replyCount === 1
								? '1 reply'
								: replyCount
									? `${replyCount} replies`
									: 'No replies yet'}
						</span>
					</li>
				{/if}
			{/each}
			{#each feed.pending as p (p.key)}
				<li in:rise class="msg mine run end sending" class:failed={p.failed}>
					<span class="gutter" aria-hidden="true"></span>
					<div class="col">
						<div class="bubble">
							{#if p.body}<MessageBody body={p.body} me={feed.me} />{/if}
							{#if p.picture}
								<PictureTile
									pending
									picture={{ url: p.picture.preview, alt: 'Your picture', width: 0, height: 0 }}
								/>
							{/if}
							{#if p.extraWords}<p class="extra-words">{p.extraWords}</p>{/if}
						</div>
						<div class="state" role="status">
							{#if p.failed}
								<Icon name="alert" size={14} />
								<span>Not sent</span>
								<button type="button" class="link" onclick={() => retry(p.key)}>Try again</button>
								<button
									type="button"
									class="link"
									onclick={() => {
										onedit(p.body);
										feed.discard(p.key);
									}}
								>
									Edit
								</button>
							{:else}
								<span class="dot" aria-hidden="true"></span>
								<span>Sending</span>
							{/if}
						</div>
					</div>
				</li>
			{/each}
		</ol>
		{#if note}
			<p class="note" role="status">{note}</p>
		{/if}
	</div>
	{#if !near && feed.loaded && feed.messages.length}
		<button
			type="button"
			class="latest"
			transition:rise={{ y: 6 }}
			onclick={() => {
				near = true;
				toEnd(true);
			}}
		>
			<Icon name="arrow-down" size={16} />
			<span>Jump to the latest</span>
		</button>
	{/if}
</div>

<EmojiPicker
	bind:open={pickerOpen}
	anchor={pickerAnchor}
	onpick={(e) => pickerFor !== null && toggle(pickerFor, e)}
/>

<PictureViewer
	bind:this={viewer}
	{pics}
	onmove={moveToLibrary ? (id) => feed.movePicture(id) : undefined}
/>

<ReportSheet
	bind:open={reportOpen}
	message={reporting}
	send={(id, reason) => feed.report(id, reason)}
/>

<Sheet bind:open={menuOpen} title="Message" closeLabel="Close">
	{#if menu}
		{@const m = menu}
		{#if m.state === 'shown' && feed.react}
			<div class="quick" role="group" aria-label="Quick reactions">
				{#each QUICK_REACTIONS as q (q)}
					<button
						type="button"
						class="q"
						aria-label="React with {q}"
						onclick={() => {
							menuOpen = false;
							toggle(m.id, q);
						}}
					>
						<EmojiGlyph value={q} />
					</button>
				{/each}
			</div>
		{/if}
		<div class="acts">
			{#if m.state === 'shown'}
				{#if feed.react}
					<Button
						variant="quiet"
						icon="smile"
						onclick={() => {
							menuOpen = false;
							openPicker(m.id, null);
						}}
					>
						More emoji
					</Button>
				{/if}
				{#if canQuote(m)}
					<Button
						variant="quiet"
						icon="reply"
						onclick={() => {
							menuOpen = false;
							onquote?.(m);
						}}
					>
						Reply
					</Button>
				{/if}
				{#if canReply(m)}
					<Button
						variant="quiet"
						icon="chat"
						onclick={() => {
							menuOpen = false;
							onreply?.(m.id);
						}}
					>
						Reply in thread
					</Button>
				{/if}
				{#if feed.pin}
					<Button
						variant="quiet"
						icon="pushpin"
						onclick={() => {
							menuOpen = false;
							void run(feed.setPin(m.id, !m.pinned));
						}}
					>
						{m.pinned ? 'Unpin' : 'Pin to the room'}
					</Button>
				{/if}
				{#if m.body}
					<Button
						variant="quiet"
						icon="copy"
						onclick={() => {
							menuOpen = false;
							void copy(m);
						}}
					>
						Copy text
					</Button>
				{/if}
				{#if m.mine}
					<Button
						variant="quiet"
						icon="close"
						onclick={() => {
							menuOpen = false;
							void run(feed.act('takedown', m.id));
						}}
					>
						Take down
					</Button>
				{/if}
				{#if feed.moderate}
					<Button
						variant="quiet"
						icon="minus-circle"
						onclick={() => {
							menuOpen = false;
							void run(feed.act('hide', m.id));
						}}
					>
						Hide
					</Button>
				{/if}
				{#if canReport(m)}
					<Button
						variant="quiet"
						icon="flag"
						onclick={() => {
							menuOpen = false;
							openReport(m);
						}}
					>
						Report to the leaders
					</Button>
				{/if}
			{:else if feed.moderate && m.state === 'hidden'}
				<Button
					variant="quiet"
					icon="check"
					onclick={() => {
						menuOpen = false;
						void run(feed.act('unhide', m.id));
					}}
				>
					Show again
				</Button>
			{/if}
		</div>
	{/if}
</Sheet>

<style>
	/* The list fills its column; "Jump to the latest" floats over its foot. */
	.frame {
		position: relative;
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
	}
	.scroll {
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
		overflow-x: hidden;
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: var(--s-3) var(--s-4) var(--s-4);
		scroll-padding-block: var(--s-6);
	}
	.loading {
		margin-top: auto;
	}
	.msgs {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-h);
		margin-top: auto;
	}

	/* ---------- the day line, the New line and a thread's reply count ---------- */
	/* A day: a hairline across with the day in a small pill on it. */
	.day {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		margin: var(--s-4) 0 var(--s-2);
		pointer-events: none;
	}
	.day::before {
		content: '';
		position: absolute;
		inset-inline: 0;
		top: 50%;
		height: 1px; /* raw-ok: a hairline */
		background: var(--ln);
	}
	.day span {
		position: relative;
		padding: var(--s-h) var(--s-3);
		border-radius: var(--r-pill);
		background: var(--sf);
		box-shadow: var(--ring);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		line-height: var(--lh-snug);
	}
	/* New: an accent hairline that ends in a small "New" tag on the right. */
	.new {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: var(--s-2) 0;
		color: var(--acc);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
	.new::before {
		content: '';
		flex: 1;
		height: 1px; /* raw-ok: a hairline */
		background: var(--acc);
	}
	/* A muted person's message folds shut for you alone; leaders still read everything. */
	.folded {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: var(--s-1) 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.folded button {
		min-height: var(--s-8);
		padding: 0 var(--s-2);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--acc);
		font: inherit;
		font-weight: var(--w-semi);
		cursor: pointer;
	}
	.folded button:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 1px; /* raw-ok: the ring sits just outside the control */
	}
	.msg.muted-away {
		display: none;
	}
	.new span {
		padding: 0 var(--s-1h);
		border-radius: var(--r-xs);
		background: var(--accbg);
		line-height: var(--lh-body);
	}
	/* In a thread: "2 replies" under the root, the rest of the line a hairline. */
	.count {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: var(--s-3) 0 var(--s-1);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
	.count::after {
		content: '';
		flex: 1;
		height: 1px; /* raw-ok: a hairline */
		background: var(--ln);
	}

	/* ---------- a message ---------- */
	/* ---------- rows ---------- */
	/* One message is a full-width row: a gutter (the avatar at the start of a run, the time on
	   hover after that), then the words. The whole row takes a quiet wash on hover and focus. */
	.msg {
		position: relative;
		display: flex;
		align-items: flex-start;
		gap: var(--s-3);
		max-width: 100%;
		margin-top: var(--s-5);
		padding: var(--s-1) var(--s-3);
		margin-inline: calc(var(--s-3) * -1);
		transition: background var(--dur-1) var(--ease-out);
	}
	.msg.run {
		margin-top: 0;
	}
	.msg:hover,
	.msg:focus-within {
		background: var(--sf2);
	}
	.msg.flash {
		background: var(--accbg);
	}
	.msg:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: -3px; /* raw-ok: the ring sits inside the row */
	}
	/* Edit in place: a small field where the words were, a hint line, two buttons for touch. */
	.editor {
		display: grid;
		gap: var(--s-1);
		min-width: min(100%, 18rem);
	}
	.editor textarea {
		box-sizing: border-box;
		width: 100%;
		min-height: var(--input-h);
		max-height: 10rem;
		padding: var(--s-2) var(--s-3);
		border: 0;
		border-radius: var(--r-sm);
		background: var(--card);
		color: var(--ink);
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--acc);
		font: inherit;
		font-size: var(--chat-text, var(--t-base));
		line-height: var(--lh-snug);
		field-sizing: content;
		resize: none;
		outline: 0;
	}
	.edit-hint {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-xs);
	}
	.edit-btns {
		display: flex;
		gap: var(--s-2);
	}
	.eb {
		min-height: var(--input-h);
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-sm);
		background: var(--card);
		color: var(--ink);
		box-shadow: var(--ring);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		cursor: pointer;
	}
	.eb.on {
		background: var(--btn);
		color: var(--btnink);
	}
	@media (pointer: fine) {
		.edit-btns {
			display: none;
		}
	}
	/* ---------- an inline reply's line (build A1) ---------- */
	.msg.has-ref {
		flex-wrap: wrap;
		row-gap: 0;
	}
	/* The line spans the row; its elbow starts over the face's centre and bends into the words. */
	.ref {
		position: relative;
		flex: 1 0 100%;
		display: flex;
		align-items: center;
		gap: var(--s-1h);
		min-width: 0;
		min-height: var(--s-6);
		padding: 0 0 0 calc(var(--s-12) + var(--s-3));
		border: 0;
		background: none;
		color: var(--ink2);
		font: inherit;
		font-size: var(--t-sm);
		text-align: start;
		cursor: pointer;
	}
	.ref:disabled {
		cursor: default;
	}
	.elbow {
		position: absolute;
		inset-inline-start: calc(var(--s-6) - var(--s-h));
		top: 50%;
		width: calc(var(--s-6) + var(--s-1));
		height: calc(var(--s-3) + var(--s-1));
		border-inline-start: var(--ring-w-2) solid var(--ln2);
		border-top: var(--ring-w-2) solid var(--ln2);
		border-start-start-radius: var(--r-sm);
	}
	.rw {
		flex: none;
		color: var(--hue, var(--ink));
		font-weight: var(--w-semi);
	}
	.rt {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.gone-words {
		font-style: italic;
	}
	.ref:not(:disabled):hover .rt {
		color: var(--ink);
	}
	.ref:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 1px; /* raw-ok: the ring sits just outside the line */
		border-radius: var(--r-xs);
	}
	/* ---------- the person's own appearance choices (Settings; data-* on the chat frame) ---------- */
	:global([data-chat-spacing='roomy']) .msg {
		margin-top: var(--s-6);
		padding-block: var(--s-2);
	}
	:global([data-chat-density='compact']) .msg {
		margin-top: var(--s-2);
		padding-block: 0;
	}
	:global([data-chat-density='compact']) .bubble {
		--chat-text: var(--t-base);
	}
	:global([data-chat-avatars='off']) .gutter {
		width: var(--s-10);
	}
	:global([data-chat-avatars='off']) .gutter :global(.avatar),
	:global([data-chat-avatars='off']) .gutter > :global(:not(time)) {
		visibility: hidden;
	}
	:global([data-chat-avatars='off']) .ref {
		padding-inline-start: calc(var(--s-10) + var(--s-3));
	}
	:global([data-chat-avatars='off']) .elbow {
		display: none;
	}
	.gutter {
		flex: none;
		display: grid;
		justify-items: center;
		width: var(--s-12);
		padding-top: var(--s-h);
	}
	/* After the first of a run: the time sits in the gutter, seen only on hover or focus. */
	.hover-time {
		padding-top: var(--s-1);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
		line-height: var(--lh-snug);
		white-space: nowrap;
		opacity: 0;
	}
	.msg:hover .hover-time,
	.msg:focus-within .hover-time {
		opacity: 1;
	}
	.col {
		flex: 1;
		display: grid;
		gap: var(--s-1);
		min-width: 0;
	}
	/* The name in the writer's own tint, then the time a quiet step after it. */
	.meta {
		display: flex;
		align-items: baseline;
		gap: var(--s-2);
		margin: 0;
		line-height: var(--lh-snug);
	}
	.who {
		padding: 0;
		border: 0;
		background: transparent;
		color: var(--hue);
		font: inherit;
		font-size: var(--t-md);
		font-weight: var(--w-semi);
	}
	/* "Leader" or the writer's team, beside the name (never Youth). */
	.chip {
		padding: 0 var(--s-1h);
		border-radius: var(--r-pill);
		background: var(--sf2);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		line-height: var(--lh-body);
	}
	button.who {
		cursor: pointer;
	}
	button.who:hover {
		text-decoration: underline;
		text-underline-offset: 0.15em; /* raw-ok: underline gap, a type detail */
	}
	button.who:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 1px; /* raw-ok: the ring sits just outside the control */
		border-radius: var(--r-xs);
	}
	.meta time {
		color: var(--ink2);
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
	}
	.wrap {
		min-width: 0;
		max-width: 100%;
	}
	/* The words: no bubble, plain ink on the page. */
	.bubble {
		color: var(--ink);
		--chat-text: var(--t-md);
		transition: opacity var(--dur-2) var(--ease-out);
	}
	.bubble.pic :global(.body) {
		margin-bottom: var(--s-1);
	}
	.quiet .bubble {
		color: var(--ink2);
	}
	.sending .bubble {
		opacity: 0.6;
	}
	.failed .bubble {
		opacity: 1;
		padding: var(--s-1) var(--s-2);
		border: 1px dashed var(--ink2); /* raw-ok: a hairline dash: sent nowhere yet */
		border-radius: var(--r-sm);
	}
	.extra-words {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.gone {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		font-style: italic;
	}
	.gone.mark {
		margin-bottom: var(--s-1);
		font-size: var(--t-xs);
		font-style: normal;
	}
	.pinned {
		display: flex;
		align-items: center;
		gap: var(--s-1);
		margin-bottom: var(--s-1);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}

	/* ---------- the hover bar ---------- */
	/* A small floating toolbar at the row's top end: three quick reactions, more emoji, reply in
	   thread, then the ••• menu. It shows on hover or focus inside and slides up a little. */
	.pill {
		position: absolute;
		top: calc(var(--s-4) * -1 + var(--bar-drop, 0px));
		inset-inline-end: var(--s-3);
		z-index: var(--z-menu);
		display: flex;
		align-items: center;
		gap: var(--s-h);
		padding: var(--s-1);
		border-radius: var(--r-sm);
		background: var(--card);
		box-shadow: var(--ring), var(--e-2);
		opacity: 0;
		transform: translateY(var(--s-1));
		pointer-events: none;
		transition:
			opacity var(--dur-1) var(--ease-out),
			transform var(--dur-1) var(--ease-out);
	}
	.msg:hover .pill,
	.msg:focus-within .pill {
		opacity: 1;
		transform: none;
		pointer-events: auto;
	}
	/* One bar at a time: a row that kept focus (after an edit, say) gives way to the one under
	   the mouse, unless its own menu is open. */
	.msgs:has(.msg:hover) .msg:not(:hover):not(:has(:popover-open)) .pill {
		opacity: 0;
		pointer-events: none;
	}
	.quickrow {
		display: flex;
	}
	.qr {
		display: grid;
		place-items: center;
		width: var(--icon-btn);
		height: var(--icon-btn);
		padding: 0;
		border: 0;
		border-radius: var(--r-xs);
		background: transparent;
		font-size: var(--t-md);
		cursor: pointer;
		transition: transform var(--dur-1) var(--ease-spring);
	}
	.qr:hover {
		background: var(--sf2);
		transform: scale(1.15);
	}
	.qr:active {
		transform: scale(0.95);
	}
	.sep {
		width: 1px; /* raw-ok: a hairline divider */
		height: var(--s-5);
		margin-inline: var(--s-h);
		background: var(--ln);
	}

	/* ---------- replies, the foot, sending ---------- */
	.replies {
		justify-self: start;
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--icon-btn);
		margin: 0;
		padding: 0 var(--s-2);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		box-shadow: none;
		color: var(--acc);
		font: inherit;
		font-size: var(--t-sm);
		cursor: pointer;
		transition:
			background var(--dur-1) var(--ease-out),
			box-shadow var(--dur-1) var(--ease-out);
	}
	.rn {
		font-weight: var(--w-semi);
		white-space: nowrap;
	}
	/* A narrow phone keeps "2 replies" on one line and drops the time of the last one. */
	@media (max-width: 479.98px) {
		.last {
			display: none;
		}
	}
	.last {
		color: var(--ink2);
		font-size: var(--t-xs);
	}
	.go {
		display: inline-grid;
		color: var(--ink2);
		opacity: 0;
		transition: opacity var(--dur-1) var(--ease-out);
	}
	.replies:hover {
		background: var(--card);
		box-shadow: var(--ring-firm);
	}
	.replies:hover .go,
	.replies:focus-visible .go {
		opacity: 1;
	}
	.replies:focus-visible,
	.link:focus-visible,
	.qr:focus-visible,
	.latest:focus-visible,
	.q:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 1px; /* raw-ok: the ring sits just outside the control */
	}
	.foot {
		display: none;
	}
	.state {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-2);
		padding-inline: var(--s-1);
		color: var(--ink2);
		font-size: var(--t-xs);
	}
	.failed .state {
		color: var(--ink);
		font-weight: var(--w-semi);
	}
	/* A small breathing dot while a message goes (still under reduced motion). */
	.dot {
		width: var(--s-1h);
		height: var(--s-1h);
		border-radius: var(--r-pill);
		background: currentColor;
		animation: breathe var(--dur-count) var(--ease-in-out) infinite alternate;
	}
	@keyframes breathe {
		from {
			opacity: 0.35;
		}
		to {
			opacity: 1;
		}
	}
	.link {
		min-height: var(--icon-btn);
		margin-block: calc(var(--s-2) * -1);
		padding: 0 var(--s-1);
		border: 0;
		background: transparent;
		color: var(--acc);
		font: inherit;
		font-weight: var(--w-semi);
		text-decoration: underline;
		text-underline-offset: 0.15em; /* raw-ok: underline gap, a type detail */
		cursor: pointer;
	}
	.link:hover {
		color: var(--ink);
	}
	.note {
		margin: var(--s-2) 0 0;
		color: var(--ink2);
		font-size: var(--t-xs);
	}

	/* ---------- Jump to the latest ---------- */
	.latest {
		position: absolute;
		bottom: var(--s-3);
		left: 50%;
		translate: -50% 0;
		z-index: var(--z-sticky);
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--icon-btn);
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-pill);
		background: var(--card);
		box-shadow: var(--ring-firm), var(--e-2);
		color: var(--ink);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		cursor: pointer;
	}
	.latest:hover {
		background: var(--sf2);
	}

	/* ---------- the touch menu ---------- */
	.quick {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin-bottom: var(--s-3);
	}
	.q {
		display: grid;
		place-items: center;
		width: var(--tap);
		height: var(--tap);
		padding: 0;
		border: 0;
		border-radius: var(--r-pill);
		background: var(--sf2);
		font-size: var(--t-lg);
		cursor: pointer;
		transition: transform var(--dur-1) var(--ease-spring);
	}
	.q:active {
		transform: scale(0.92);
	}
	.acts {
		display: grid;
		gap: var(--s-1);
	}
	@media (pointer: coarse) {
		.pill {
			display: none;
		}
		/* The run's More button rests at the row's end, so it adds no height. */
		.foot {
			position: absolute;
			bottom: 0;
			inset-inline-end: 0;
			display: flex;
		}
		.msg.end:has(.foot) .col {
			padding-inline-end: var(--tap);
		}
		.latest {
			min-height: var(--tap);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.pill,
		.bubble,
		.msg,
		.qr,
		.q,
		.go,
		.replies {
			transition: none;
		}
		.qr:hover,
		.q:active {
			transform: none;
		}
		.dot {
			animation: none;
		}
	}
	/* Build C: the "edited" mark and a Hub line's link, quiet beside the words. */
	.edited {
		color: var(--ink2);
		font-size: var(--t-xs);
	}
	.botlink {
		display: inline-block;
		margin-top: var(--s-1);
		color: var(--acc);
		font-size: var(--t-sm);
	}
</style>
