<script lang="ts">
	// The order of one service as a leader changes it (DESIGN.md "The order list"): the list everyone
	// reads, with its controls. It ends in a row that is always ready (ReadyRow), which can be moved
	// up to add in the middle. Each row moves by its grip, by Move up and Move down, and with Alt and
	// the arrows, so a whole order is planned on a phone with no drag. A row opens its item in the
	// page's side panel with the order still in view; a heading is renamed where it stands.
	//
	// It saves as you go, one call at a time, with "Saved" in words. Every save names the version
	// it was loaded at: a stale one changes nothing, says who changed it, and keeps these words
	// until the person chooses. A working copy is a private draft until "Show on the page". "Send"
	// (SendOrder) only opens a review; a leader's press there is the only way an email goes.
	import { onDestroy, tick, untrack, type Snippet } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { Button, ConfirmSheet, Menu, StaleNote } from '#lib/components/ui/index.js';
	import { listFlip, rise } from '#lib/motion.js';
	import { usePageKeys } from '#lib/page-keys.svelte.js';
	import { toast } from '#lib/toast.svelte.js';
	import Icon from '#lib/components/Icon.svelte';
	import { colsOf, gridStyle, linesOf, orderTotal, viewWords } from '#lib/order-rows.js';
	import { itemFromLeft, waitingLines, type LeftLine } from '#lib/order-from-doc.js';
	import { receivedLabel } from '#lib/worship.js';
	import { insertBefore, renameSection, typedItem, type Typed } from '#lib/order-typing.js';
	import { twinIn } from '#lib/order-twins.js';
	import {
		checkServiceItems,
		orderFromItems,
		SERVICE_ORDER_LIMITS,
		type ServiceItem
	} from '#lib/service-order.js';
	import {
		liveItems,
		moveItem,
		moveItemTo,
		moveKey,
		sectionsOf,
		type EditorService,
		type OrderEditorData
	} from '#lib/service-order-edit.js';
	import { servicePanel, type PanelContent } from '../service-panel.svelte.js';
	import MusicEdit from '#lib/components/music/MusicEdit.svelte';
	import type { MusicView } from '#lib/music.js';
	import OrderCells from './OrderCells.svelte';
	import OrderItemPanel from './OrderItemPanel.svelte';
	import NewerDocument from './NewerDocument.svelte';
	import ReadyRow from './ReadyRow.svelte';
	import WaitingLines from './WaitingLines.svelte';
	import SendOrder from './SendOrder.svelte';
	import { postOrder } from './order-post.js';
	import { orderSig } from '#lib/order-send.js';

	let {
		service,
		data,
		date,
		late = [],
		music = {},
		sendMusic,
		onread
	}: {
		service: EditorService;
		data: OrderEditorData;
		date: string;
		/** Items changed late, marked on their rows. */
		late?: string[];
		/** The charts, lyrics and recordings on each item, by its id. */
		music?: Record<string, MusicView[]>;
		/** "Send the music", beside the order's own Send. */
		sendMusic?: Snippet;
		/** "As the team sees it". */
		onread: () => void;
	} = $props();

	type SaveState =
		'idle' | 'waiting' | 'saving' | 'saved' | 'naming' | 'invalid' | 'error' | 'stale';

	// The working copy lives here; the page's data seeds it and refreshes it only when the server
	// has something newer and nothing typed here is waiting.
	// svelte-ignore state_referenced_locally
	let items = $state<ServiceItem[]>(structuredClone(service.order?.items ?? []));
	// svelte-ignore state_referenced_locally
	let version = $state(service.order?.version ?? 0);
	// svelte-ignore state_referenced_locally
	let sharedAt = $state<string | null>(service.order?.sharedAt ?? null);
	// svelte-ignore state_referenced_locally
	let changed = $state(service.order?.changedSinceShared ?? false);
	let saving = $state<SaveState>('idle');
	let message = $state('');
	let problems = $state<Record<string, Record<string, string>>>({});
	let stale = $state<{
		words: string;
		version: number;
		items: ServiceItem[];
		sharedAt: string | null;
	} | null>(null);
	let openId = $state<string | null>(null);
	let busy = $state<'' | 'share' | 'unshare' | 'restart' | 'setlist' | 'twin'>('');
	let confirmRestart = $state(false);
	let root = $state<HTMLElement>();
	let timer: ReturnType<typeof setTimeout> | undefined;
	let inFlight: Promise<void> | null = null;
	let again = false;
	/** Something was typed after the save in flight was sent: it is still to save. */
	let edited = false;
	// A save or an Undo can finish after the person has moved on, so what it saves to never changes.
	// svelte-ignore state_referenced_locally
	const target = { date, serviceId: service.serviceId, service: service.service };
	let gone = false;

	$effect(() => {
		const o = service.order;
		if (!o) return;
		if (o.version > version && (saving === 'idle' || saving === 'saved')) {
			items = structuredClone(o.items);
			version = o.version;
			sharedAt = o.sharedAt;
			changed = o.changedSinceShared;
		}
	});

	const live = $derived(liveItems(items));
	const removed = $derived(items.filter((i) => i.archived));
	const keys = $derived(new Map(service.setlist.map((s) => [s.id, s.songKey])));
	const order = $derived(orderFromItems(service.service, [], items, keys));
	const lines = $derived(linesOf(order, service.startAt));
	const cols = $derived(colsOf(lines));
	const total = $derived(orderTotal(order, service.startAt));
	const sections = $derived(sectionsOf(items));
	const openAt = $derived(openId ? live.findIndex((i) => i.id === openId) : -1);
	const open = $derived(openAt >= 0 ? live[openAt] : null);
	const post = (name: string, fields: Record<string, string | number>) =>
		postOrder(name, { ...fields, ...target });

	// ---------- saving ----------

	/**
	 * The checker's words for what is on screen now, so a problem goes as soon as it is fixed. A new
	 * item that has no name yet is not a problem while it is open: it is being named.
	 */
	function recheck() {
		const check = checkServiceItems($state.snapshot(items));
		if (check.ok) {
			problems = {};
			return check;
		}
		const shown = structuredClone(check.problems);
		const naming = openId ? items.find((i) => i.id === openId && !i.title.trim()) : null;
		if (naming && shown[naming.id]) {
			delete shown[naming.id].title;
			if (!Object.keys(shown[naming.id]).length) delete shown[naming.id];
		}
		problems = shown;
		return check;
	}

	function change(next: ServiceItem[]) {
		items = next;
		edited = true;
		recheck();
		if (saving === 'stale') return; // Kept here until the person chooses.
		saving = 'waiting';
		clearTimeout(timer);
		timer = setTimeout(() => save().then(() => (gone ? invalidateAll() : undefined)), 700);
	}

	async function save(): Promise<void> {
		clearTimeout(timer);
		if (saving === 'stale') return;
		if (inFlight) {
			again = true;
			return inFlight;
		}
		const check = recheck();
		if (!check.ok) {
			const naming = !Object.keys(problems).length;
			message = naming ? 'Give the new item a name and it saves.' : check.message;
			saving = naming ? 'naming' : 'invalid';
			return;
		}
		saving = 'saving';
		edited = false;
		inFlight = (async () => {
			try {
				const r = await post('orderSave', {
					items: JSON.stringify(check.items),
					version
				});
				if (r.type === 'success') {
					version = Number(r.data?.version ?? version + 1);
					if (sharedAt) changed = true;
					saving = again || edited ? 'waiting' : 'saved';
					// The same item in another service took the change: the page reads its order again.
					if (r.data?.others && saving === 'saved') void invalidateAll();
				} else if (r.type === 'failure' && r.data?.stale) {
					const s = r.data.stale as {
						version: number;
						items: ServiceItem[];
						sharedAt: string | null;
					};
					stale = { words: String(r.data.message ?? ''), ...s };
					saving = 'stale';
					again = false;
				} else if (r.type === 'failure') {
					problems = (r.data?.problems as typeof problems) ?? {};
					message = String(r.data?.message ?? 'That did not save.');
					saving = 'invalid';
				} else {
					message = 'That did not save. Check your connection; your words are still here.';
					saving = 'error';
				}
			} catch {
				message = 'That did not save. Check your connection; your words are still here.';
				saving = 'error';
			}
		})();
		await inFlight;
		inFlight = null;
		if (again) {
			again = false;
			return save();
		}
	}

	// Leaving with something waiting: it still saves, and the page is told once it has.
	onDestroy(() => {
		gone = true;
		const mine = version !== service.order?.version || saving === 'waiting' || !!inFlight;
		if (servicePanel.content === itemPanel) servicePanel.close();
		if (mine) void flush().then(() => invalidateAll());
	});

	/** Finish any save waiting before a step that needs the newest version. */
	export async function flush(): Promise<boolean> {
		while (saving === 'waiting' || saving === 'saving') {
			// Joining the one on its way, never asking for another: that would never end.
			if (inFlight) await inFlight;
			else await save();
			await tick();
		}
		return saving === 'saved' || saving === 'idle';
	}

	/** The version this copy was last saved or loaded at. */
	export const savedVersion = () => version;

	function loadTheirs() {
		if (!stale) return;
		items = structuredClone(stale.items);
		version = stale.version;
		sharedAt = stale.sharedAt;
		stale = null;
		saving = 'idle';
		if (openId && !items.some((i) => i.id === openId)) openId = null;
	}

	function keepMine() {
		if (!stale) return;
		version = stale.version;
		sharedAt = stale.sharedAt;
		stale = null;
		saving = 'waiting';
		void save();
	}

	// ---------- the list ----------

	const openTitle = () => open?.title || 'Untitled item';
	const itemPanel: PanelContent = {
		get title() {
			return openTitle();
		},
		get subtitle() {
			return viewWords(service);
		},
		get body() {
			return itemBody;
		}
	};
	function openItem(id: string) {
		openId = id;
		if (!(servicePanel.open && servicePanel.content === itemPanel)) servicePanel.show(itemPanel);
	}

	// Leaving an item that is still being named: try again, so its problem shows beside it.
	$effect(() => {
		void openId;
		untrack(() => {
			if (saving === 'naming') void save();
		});
	});

	// The panel was closed, or shows something else: no item is open any more.
	$effect(() => {
		if (!servicePanel.open || servicePanel.content !== itemPanel) untrack(() => (openId = null));
	});
	// The open item went (removed, or their version loaded): the panel goes with it.
	$effect(() => {
		if (openId && !open && servicePanel.content === itemPanel) servicePanel.close();
	});

	async function focusRow(id: string) {
		await tick();
		root?.querySelector<HTMLElement>(`[data-row="${id}"]`)?.focus();
	}

	function move(id: string, dir: 'up' | 'down' | 'top' | 'bottom') {
		const next = moveItem(items, id, dir);
		if (next.every((i, n) => i === items[n])) return;
		change(next);
	}

	// ---------- the row that is always ready ----------

	const READY = 'ready';
	let ready = $state<ReadyRow>();
	/** The item the ready row stands before; null is the end of the order. */
	let readyBefore = $state<string | null>(null);
	/** A heading just typed, waiting for its first item. */
	let heading = $state('');
	const readyAt = $derived.by(() => {
		const at = readyBefore ? live.findIndex((i) => i.id === readyBefore) : -1;
		return at < 0 ? live.length : at;
	});
	const readySection = $derived(
		heading || live[readyAt - 1]?.section || live[readyAt]?.section || 'Worship'
	);
	/** The rows as drawn: every item, and the ready row in its place. */
	const drawn = $derived.by(() => {
		const rows = live.map((item, n) => ({
			key: item.id,
			section: item.section,
			item: item as ServiceItem | null,
			line: lines[n]
		}));
		rows.splice(readyAt, 0, { key: READY, section: readySection, item: null, line: lines[0] });
		return rows;
	});
	const songTitles = $derived(
		[...new Set([...service.setlist.map((s) => s.title), ...data.songs.map((s) => s.title)])].slice(
			0,
			400
		)
	);

	function addTyped(t: Typed) {
		if (t.kind === 'heading') {
			// In the middle of a part it splits it: what follows goes under the new heading.
			const next = live[readyAt];
			if (next && live[readyAt - 1]?.section === next.section)
				change(renameSection(items, next.id, t.title));
			heading = t.title;
			return;
		}
		const item = typedItem(t, readySection, data.songs, service.setlist);
		change(insertBefore(items, live[readyAt]?.id ?? null, item));
		heading = '';
	}
	function placeReady(before: string | null) {
		readyBefore = before;
		heading = '';
		void tick().then(() => ready?.focus());
	}
	// The page's single keys while the order can be changed: the ready row, its kind already picked,
	// and the line in focus (or under the pointer) taken away, with Undo as from its own menu.
	function removeHere() {
		const at =
			document.activeElement?.closest<HTMLElement>('li.item[data-id]') ??
			listEl?.querySelector<HTMLElement>('li.item[data-id]:hover');
		if (!at || !listEl?.contains(at)) return false;
		const id = at.dataset.id!;
		const n = live.findIndex((i) => i.id === id);
		const next = live[n + 1] ?? live[n - 1];
		const inRow = at.contains(document.activeElement);
		remove(id);
		if (inRow && next) void focusRow(next.id);
	}
	usePageKeys(() => [
		{ key: 'i', label: 'Add an item to the order', run: () => ready?.start('item') },
		{ key: 's', label: 'Add a song', run: () => ready?.start('song') },
		{ key: 'm', label: 'Add media', run: () => ready?.start('media') },
		{ key: 'h', label: 'Add a heading', run: () => ready?.start('heading') },
		{ key: 'x', label: 'Remove the line you are on', run: removeHere }
	]);
	function stepReady(dir: 'up' | 'down') {
		const to = readyAt + (dir === 'up' ? -1 : 1);
		if (to < 0 || to > live.length) return;
		placeReady(live[to]?.id ?? null);
	}

	// ---------- headings ----------

	let naming = $state('');
	let nameText = $state('');
	async function startNaming(id: string, section: string) {
		naming = id;
		nameText = section;
		await tick();
		const box = document.getElementById(`sec-${id}`) as HTMLInputElement | null;
		box?.focus();
		box?.select();
	}
	function doneNaming(keep: boolean) {
		const id = naming;
		if (!id) return;
		naming = '';
		if (!keep || !nameText.trim()) return;
		if (id === READY) heading = nameText.trim();
		else if (items.find((i) => i.id === id)?.section !== nameText.trim())
			change(renameSection(items, id, nameText));
	}

	// A move from the row's menu: the menu closes, so focus goes to the moved row (not the page).
	function moveAndFocus(id: string, dir: 'up' | 'down') {
		move(id, dir);
		void focusRow(id);
	}

	// Drag to reorder (pointer). The grip is only a shortcut: Alt and the arrows, "Move up" and
	// "Move down" in the row's menu and the item's panel do the same, so nothing needs a drag
	// (WCAG 2.5.7). A drop saves through `change`, the same path as every other edit.
	let drag = $state<{ id: string; before: string | null } | null>(null);
	let listEl = $state<HTMLElement | null>(null);
	const lastOther = $derived(live.findLast((i) => i.id !== drag?.id)?.id);

	function dragStart(e: PointerEvent, id: string) {
		if (e.button !== 0) return;
		e.preventDefault();
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		drag = { id, before: id };
	}
	function dragMove(e: PointerEvent) {
		if (!drag || !listEl) return;
		let before: string | null = null;
		// A waiting line let go away from the order goes back to where it was.
		const box = listEl.getBoundingClientRect();
		if (
			drag.id.startsWith(LINE) &&
			(e.clientX < box.left || e.clientX > box.right || e.clientY < box.top - 24)
		) {
			drag = { id: drag.id, before: drag.id };
			return;
		}
		for (const li of listEl.querySelectorAll<HTMLElement>('li.item')) {
			if (li.dataset.id === drag.id) continue;
			const r = li.getBoundingClientRect();
			if (e.clientY < r.top + r.height / 2) {
				before = li.dataset.id ?? null;
				break;
			}
		}
		if (before !== drag.before) drag = { id: drag.id, before };
	}
	function dragEnd(e: PointerEvent, commit: boolean) {
		const d = drag;
		drag = null;
		(e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId);
		if (!d || !commit) return;
		if (d.id === READY) {
			if (d.before !== READY) placeReady(d.before);
			return;
		}
		if (d.id.startsWith(LINE)) {
			const line = waiting.find((l) => LINE + l.id === d.id);
			if (line && d.before !== d.id) placeLine(line, d.before);
			return;
		}
		const next = moveItemTo(items, d.id, d.before);
		if (next.every((i, n) => i === items[n])) return;
		change(next);
	}

	function onRowKey(e: KeyboardEvent, id: string) {
		const dir = moveKey(e);
		if (!dir) return;
		e.preventDefault();
		move(id, dir);
		void focusRow(id);
	}

	function remove(id: string) {
		const before = items;
		const it = items.find((i) => i.id === id);
		if (!it) return;
		const at = live.findIndex((i) => i.id === id);
		change(items.map((i) => (i.id === id ? { ...i, archived: true } : i)));
		if (openId === id) openId = live[at + 1]?.id ?? live[at - 1]?.id ?? null;
		toast.show({
			message: `Removed ${it.title ? `“${it.title}”` : 'the item'}.`,
			undo: () => change(before)
		});
	}

	function putBack(id: string) {
		const back = items.find((i) => i.id === id);
		if (!back) return;
		change([...live, { ...back, archived: false }, ...removed.filter((i) => i.id !== id)]);
	}

	function update(next: ServiceItem) {
		change(items.map((i) => (i.id === next.id ? next : i)));
	}

	function walk(step: 1 | -1) {
		const n = live[openAt + step];
		if (n) openId = n.id;
	}

	// ---------- the other services of the day ----------

	/** Each service of the day, and whether the open item is in it. */
	const times = $derived.by(() => {
		const it = open;
		if (!it || data.services.length < 2) return [];
		const others = data.services
			.filter((s) => s.key !== service.key)
			.map((s) => ({ s, on: !!twinIn(s.order?.items ?? [], it.twin) }));
		const alone = !others.some((o) => o.on);
		return data.services.map((s) => {
			const other = others.find((o) => o.s === s);
			return {
				key: s.key,
				words: viewWords(s),
				on: other ? other.on : true,
				disabled: busy === 'twin' || (other ? !s.order : alone),
				why: other && !s.order ? 'Its own order has not been started yet.' : ''
			};
		});
	});
	async function setTime(key: string, on: boolean) {
		const it = open;
		if (!it) return;
		if (key === service.key) return remove(it.id);
		busy = 'twin';
		try {
			if (!(await flush())) return;
			const r = await post('orderTwin', {
				itemId: it.id,
				other: key,
				on: on ? 'yes' : 'no',
				version
			});
			if (r.type === 'success') {
				version = Number(r.data?.version ?? version);
				if (Array.isArray(r.data?.items)) items = structuredClone(r.data.items as ServiceItem[]);
				if (r.data?.message) toast.show({ message: String(r.data.message), tone: 'ok' });
				await invalidateAll();
			} else refused(r);
		} finally {
			busy = '';
		}
	}

	/** A refusal: someone else's newer copy, or the hub's words. */
	function refused(r: Awaited<ReturnType<typeof post>>) {
		if (r.type === 'failure' && r.data?.stale) {
			const s = r.data.stale as { version: number; items: ServiceItem[]; sharedAt: string | null };
			stale = { words: String(r.data.message ?? ''), ...s };
			saving = 'stale';
		} else
			toast.show({
				message: String(
					(r.type === 'failure' && r.data?.message) || 'That did not work. Try again.'
				),
				tone: 'error'
			});
	}

	async function addToSetlist() {
		const it = open;
		if (!it) return;
		busy = 'setlist';
		const r = await post('orderSetlist', { title: it.title, songKey: it.songKey });
		busy = '';
		if (r.type === 'success' && r.data?.setlistId) {
			update({ ...it, setlistId: Number(r.data.setlistId) });
			toast.show({ message: "On the band's setlist.", tone: 'ok' });
			await invalidateAll();
		} else
			toast.show({
				message: String((r.type === 'failure' && r.data?.message) || 'That did not work.'),
				tone: 'error'
			});
	}

	// ---------- show, take off, start again ----------

	async function step(
		name: 'orderShare' | 'orderUnshare' | 'orderRestart',
		fields: Record<string, string | number>,
		kind: typeof busy
	) {
		busy = kind;
		try {
			const r = await post(name, fields);
			if (r.type === 'success') {
				if (r.data?.version) version = Number(r.data.version);
				if (r.data && 'sharedAt' in r.data) sharedAt = (r.data.sharedAt as string | null) ?? null;
				if (name === 'orderShare') changed = false;
				toast.show({ message: String(r.data?.message ?? 'Done.'), tone: 'ok' });
				await invalidateAll();
				return true;
			}
			refused(r);
			return false;
		} finally {
			busy = '';
		}
	}

	async function share() {
		if (!(await flush())) return;
		await step('orderShare', { version }, 'share');
	}

	async function unshare() {
		if (!(await flush())) return;
		await step('orderUnshare', { version }, 'unshare');
	}

	async function restart() {
		if (!(await flush())) return;
		if (await step('orderRestart', { version }, 'restart')) {
			confirmRestart = false;
			openId = null;
		}
	}

	const saveWords = $derived(
		saving === 'saving' || saving === 'waiting'
			? 'Saving'
			: saving === 'saved'
				? 'Saved'
				: saving === 'naming'
					? 'Not saved yet'
					: saving === 'invalid' || saving === 'error'
						? 'Not saved'
						: ''
	);
	/** The order on screen differs from what was last sent ("Send an update" only then). */
	const sentChanged = $derived(!!service.send && orderSig(items) !== service.send.sig);
	/** Send is the region's one solid button while it is offered. */
	const sendOffered = $derived(
		!service.send ||
			service.send.state === 'stopped' ||
			(sentChanged && service.send.state === 'sent')
	);
	// ---------- the document that came in ----------

	// What was left out or let back here, until the page's data says the same.
	let outHere = $state<Record<string, boolean>>({});
	const droppedIds = $derived(
		(service.file?.left ?? [])
			.map((l) => l.id)
			.filter((id) => outHere[id] ?? service.file!.dropped.includes(id))
	);
	const waiting = $derived(waitingLines(service.file?.left ?? [], items, droppedIds));
	const leftOut = $derived((service.file?.left ?? []).filter((l) => droppedIds.includes(l.id)));
	/** A line being dragged in is named apart from the order's own items. */
	const LINE = 'line:';

	function placeLine(line: LeftLine, before: string | null) {
		const section =
			(before ? live.find((i) => i.id === before)?.section : live.at(-1)?.section) ?? readySection;
		const was = items;
		const item = itemFromLeft(line, section);
		change(insertBefore(items, before, item));
		toast.show({ message: 'Added to the order.', tone: 'ok', undo: () => change(was) });
		void focusRow(item.id);
	}
	async function leaveOut(line: LeftLine, out: boolean) {
		outHere = { ...outHere, [line.id]: out };
		const r = await post('orderLine', { lineId: line.id, out: out ? 'yes' : 'no' });
		if (r.type === 'success') return;
		outHere = { ...outHere, [line.id]: !out };
		refused(r);
	}

	let docBusy = $state('');
	/** The list is about to be replaced by what the document says: nothing may be typed over it. */
	let held = $state(false);
	async function answerDoc(keys: string[], use: boolean) {
		const file = service.file;
		if (!file || docBusy) return;
		docBusy = keys.length > 1 ? 'all' : keys[0];
		try {
			held = true;
			if (!(await flush())) return;
			const r = await post('orderDoc', {
				docId: file.docId,
				keys: keys.join(','),
				use: use ? 'yes' : 'no',
				version
			});
			if (r.type === 'success') {
				if (r.data?.version) version = Number(r.data.version);
				if (Array.isArray(r.data?.items)) {
					items = structuredClone(r.data.items as ServiceItem[]);
					if (sharedAt) changed = true;
				}
				toast.show({ message: String(r.data?.message ?? 'Done.'), tone: 'ok' });
			} else refused(r);
			held = false;
			await invalidateAll();
		} finally {
			held = false;
			docBusy = '';
		}
	}

	const shareWords = $derived(
		!sharedAt
			? 'Draft: only leaders can see it.'
			: changed
				? 'Changed since it went on the page.'
				: 'On the page for everyone.'
	);
</script>

{#snippet itemMusic()}
	{#if open}
		{#key open.id}
			<MusicEdit {...target} item={open} name={openTitle()} files={music[open.id] ?? []} {flush} />
		{/key}
	{/if}
{/snippet}
{#snippet itemBody()}
	{#if open}
		{@const at = open}
		<div class="hold" inert={held}>
			<OrderItemPanel
				item={at}
				index={openAt}
				total={live.length}
				{sections}
				songs={data.songs}
				setlist={service.setlist}
				people={data.people}
				problems={problems[at.id]}
				setlistEdit={data.setlistEdit}
				bandPlays={!!service.bandKey}
				addingToSetlist={busy === 'setlist'}
				{times}
				ontime={setTime}
				onchange={update}
				onstep={walk}
				onmove={(d) => move(at.id, d)}
				onremove={() => remove(at.id)}
				onsetlist={addToSetlist}
				music={at.kind === 'song' || music[at.id]?.length ? itemMusic : undefined}
			/>
		</div>
	{/if}
{/snippet}

<div class="ed" bind:this={root} inert={held}>
	<div class="bar">
		<div class="state">
			<p class="share" class:draft={!sharedAt || changed}>{shareWords}</p>
			<p class="saved" aria-live="polite">{saveWords}</p>
		</div>
		<div class="acts">
			{#if !sharedAt || changed}
				<Button
					icon="eye"
					variant={sendOffered ? 'secondary' : 'primary'}
					busy={busy === 'share'}
					busyLabel="Showing"
					disabled={!live.length}
					onclick={share}
				>
					{sharedAt ? 'Show the changes' : 'Show on the page'}
				</Button>
			{/if}
			<SendOrder
				{service}
				{date}
				mail={data.mail}
				hasItems={live.length > 0}
				changed={sentChanged}
				{flush}
			/>
			{@render sendMusic?.()}
			<Menu
				icon="more"
				label="More for this order"
				items={[
					{ label: 'As the team sees it', onselect: onread },
					...(sharedAt ? [{ label: 'Take it off the page', onselect: unshare }] : []),
					{ label: 'Start again', danger: true, onselect: () => (confirmRestart = true) }
				]}
			/>
		</div>
	</div>

	{#if saving === 'stale' && stale}
		<div transition:rise>
			<StaleNote title={stale.words} action="Load their version" onuse={loadTheirs}>
				Your changes are still here and not saved.
				<Button variant="quiet" size="sm" onclick={keepMine}>Keep mine and save</Button>
			</StaleNote>
		</div>
	{:else if saving === 'invalid' || saving === 'error'}
		<p class="err" role="alert" in:rise>{message}</p>
	{/if}

	{#if service.order?.source === 'document' && !sharedAt}
		<p class="mark">
			From the document that came in{service.file && !service.file.changes.length
				? ` ${receivedLabel(service.file.receivedAt)}`
				: ''}, check it.{service.file?.byAi ? ' A computer picked the items out of it.' : ''}
		</p>
	{/if}
	{#if service.file?.changes.length && saving !== 'stale'}
		<NewerDocument
			file={service.file}
			busy={docBusy}
			onuse={(keys) => answerDoc(keys, true)}
			onkeep={(keys) => answerDoc(keys, false)}
		/>
	{/if}

	<div class="work" class:two={waiting.length > 0}>
		{#if waiting.length || service.file?.uncounted}
			<WaitingLines
				lines={waiting}
				uncounted={service.file?.uncounted}
				dragging={drag?.id.startsWith(LINE) ? drag.id.slice(LINE.length) : null}
				onadd={(line) => placeLine(line, live[readyAt]?.id ?? null)}
				onout={(line) => leaveOut(line, true)}
				ongrip={(e, id) => dragStart(e, LINE + id)}
				ongripmove={dragMove}
				ongripend={dragEnd}
			/>
		{/if}
		<div class="list-wrap" style={gridStyle(cols)}>
			{#if live.length && (cols.length || cols.who || cols.notes)}
				<div class="cols" aria-hidden="true"><OrderCells {cols} /></div>
			{/if}
			<ol
				class="list"
				class:dragged={drag !== null}
				bind:this={listEl}
				aria-label="Order of service, {viewWords(service)}"
			>
				{#each drawn as row, i (row.key)}
					{@const item = row.item}
					<li
						class={item ? 'item' : 'add'}
						class:dragging={drag?.id === row.key}
						class:drop-before={drag !== null && drag.id !== row.key && drag.before === row.key}
						class:drop-end={drag !== null && drag.before === null && row.key === lastOther}
						data-id={row.key}
						animate:listFlip
					>
						{#if i === 0 ? item || heading : drawn[i - 1].section !== row.section}
							<div class="sec">
								{#if naming === row.key}
									<input
										id="sec-{row.key}"
										aria-label="Name of this part"
										maxlength={SERVICE_ORDER_LIMITS.section}
										bind:value={nameText}
										onblur={() => doneNaming(true)}
										onkeydown={(e) => {
											if (e.key === 'Enter') doneNaming(true);
											else if (e.key === 'Escape') {
												e.stopPropagation();
												doneNaming(false);
											}
										}}
									/>
								{:else}
									<button
										type="button"
										title="Rename this heading"
										onclick={() => startNaming(row.key, row.section)}
									>
										{row.section}<span class="visually-hidden">, rename this heading</span>
										<Icon name="edit" size={14} />
									</button>
								{/if}
							</div>
						{/if}
						<div class="row" class:open={openId === row.key} class:bad={!!problems[row.key]}>
							<span
								class="grip"
								aria-hidden="true"
								role="presentation"
								onpointerdown={(e) => dragStart(e, row.key)}
								onpointermove={dragMove}
								onpointerup={(e) => dragEnd(e, true)}
								onpointercancel={(e) => dragEnd(e, false)}
							>
								<Icon name="grip" size={18} stroke={2.2} />
							</span>
							{#if item}
								<button
									type="button"
									class="hit"
									data-row={item.id}
									data-tour={i === 0 ? 'order-item' : undefined}
									aria-current={openId === item.id ? 'true' : undefined}
									aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
									onclick={() => openItem(item.id)}
									onkeydown={(e) => onRowKey(e, item.id)}
								>
									<OrderCells
										line={row.line}
										{cols}
										music={music[item.id]?.length}
										late={late.includes(item.id)}
									/>
								</button>
								<div class="menu">
									<Menu
										icon="more"
										label="More for {item.title || 'this item'}"
										items={[
											{ label: 'Open', onselect: () => openItem(item.id) },
											...(live[0] !== item
												? [{ label: 'Move up', onselect: () => moveAndFocus(item.id, 'up') }]
												: []),
											...(live[live.length - 1] !== item
												? [{ label: 'Move down', onselect: () => moveAndFocus(item.id, 'down') }]
												: []),
											{
												label: 'Add an item below',
												onselect: () =>
													placeReady(live[live.findIndex((x) => x.id === item.id) + 1]?.id ?? null)
											},
											{ label: 'Remove', danger: true, onselect: () => remove(item.id) }
										]}
									/>
								</div>
							{:else}
								<div class="ready-in">
									<ReadyRow
										bind:this={ready}
										id="order-add"
										songs={songTitles}
										moved={readyBefore !== null}
										onadd={addTyped}
										onmove={stepReady}
										onhome={() => placeReady(null)}
									/>
								</div>
							{/if}
						</div>
					</li>
				{/each}
			</ol>
			{#if total}<p class="total">Total {total}</p>{/if}
			{#if leftOut.length}
				<details class="removed">
					<summary>Left out of the document ({leftOut.length})</summary>
					<ul>
						{#each leftOut as line (line.id)}
							<li>
								<span>{line.text}</span>
								<Button variant="quiet" size="sm" onclick={() => leaveOut(line, false)}>
									Bring back
								</Button>
							</li>
						{/each}
					</ul>
				</details>
			{/if}
			{#if removed.length}
				<details class="removed">
					<summary>Removed ({removed.length})</summary>
					<ul>
						{#each removed as r (r.id)}
							<li>
								<span>{r.title || 'Untitled item'}</span>
								<Button variant="quiet" size="sm" onclick={() => putBack(r.id)}>Put back</Button>
							</li>
						{/each}
					</ul>
				</details>
			{/if}
		</div>
	</div>
</div>

<ConfirmSheet
	bind:open={confirmRestart}
	title="Start this order again?"
	body="This order is put away, not deleted, and comes off the page if it is on it. Then you choose where to start again."
	confirmLabel="Start again"
	tone="danger"
	busy={busy === 'restart'}
	busyLabel="Putting away"
	onconfirm={restart}
/>

<style>
	.hold {
		display: contents;
	}
	.ed {
		container: order-work / inline-size;
		display: grid;
		gap: var(--s-4);
		min-width: 0;
	}
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
	}
	.state {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--s-1) var(--s-3);
		min-width: 0;
	}
	.share,
	.saved {
		margin: 0;
		font-size: var(--t-sm);
	}
	.share {
		font-weight: var(--w-bold);
	}
	.share.draft {
		color: var(--ink2);
	}
	.saved {
		color: var(--ink2);
	}
	/* Beside the state while there is room, its own full row when there is not: never adrift. */
	.acts {
		flex: 1 1 24rem;
		min-width: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: flex-end;
		gap: var(--s-2);
	}
	/* On a phone the buttons wrap, so they start at one edge. */
	@media (max-width: 639.98px) {
		.acts {
			justify-content: flex-start;
		}
	}
	.err {
		margin: 0;
		color: var(--badink);
		font-size: var(--t-sm);
	}
	.mark {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.work {
		display: grid;
		gap: var(--s-4);
		align-items: start;
		min-width: 0;
	}
	/* The waiting lines stand beside the order once both have room, and over it before that. */
	@container order-work (min-width: 720px) {
		.work.two {
			grid-template-columns: minmax(0, 1fr) minmax(15rem, 20rem);
		}
		.work.two > :global(.waiting) {
			order: 1;
			position: sticky;
			top: var(--s-4);
		}
	}
	.list-wrap {
		container: order-list / inline-size;
		display: grid;
		min-width: 0;
	}
	.cols {
		padding: 0 calc(var(--tap) + var(--s-2)) var(--s-2) calc(var(--s-8) + var(--s-4));
		border-bottom: 1px solid var(--ln);
	}
	.list {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.item,
	.add {
		min-width: 0;
	}
	.grip {
		flex: none;
		display: grid;
		place-items: center;
		align-self: stretch;
		width: var(--s-8);
		color: var(--ink2);
		cursor: grab;
		touch-action: none;
		user-select: none;
		transition: color var(--dur-1) var(--ease-out);
	}
	.row:hover .grip,
	.grip:active {
		color: var(--ink);
	}
	.list.dragged,
	.list.dragged .grip {
		cursor: grabbing;
	}
	.dragging .row {
		opacity: 0.55;
		background: var(--sf2);
	}
	/* The drop line: where the row will land, in the accent, never colour alone (the row also
	   moves when it lands). */
	.row {
		position: relative;
	}
	.drop-before .row::before,
	.drop-end .row::after {
		content: '';
		position: absolute;
		inset-inline: 0;
		height: 3px; /* raw-ok: a drop line is a line, not text or space */
		border-radius: var(--r-pill);
		background: var(--acc);
		z-index: 1;
	}
	.drop-before .row::before {
		top: calc(var(--s-h) * -1);
	}
	.drop-end .row::after {
		bottom: calc(var(--s-h) * -1);
	}
	.sec {
		padding: var(--s-3) var(--s-2) 0;
		border-bottom: 1px solid var(--ln);
	}
	.sec button,
	.sec input {
		min-height: var(--s-8);
		padding: 0;
		border: 0;
		background: none;
		color: var(--ink2);
		font: inherit;
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-caps);
		text-align: start;
		text-transform: uppercase;
	}
	.sec button {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		max-width: 100%;
		overflow-wrap: anywhere;
		cursor: pointer;
	}
	.sec button > :global(svg) {
		flex: none;
		opacity: 0;
		transition: opacity var(--dur-1) var(--ease-out);
	}
	.sec button:hover > :global(svg),
	.sec button:focus-visible > :global(svg) {
		opacity: 1;
	}
	.sec input {
		width: 100%;
		color: var(--ink);
	}
	.sec button:focus-visible,
	.sec input:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: var(--ring-w-2);
	}
	@media (pointer: coarse) {
		.sec button,
		.sec input {
			min-height: var(--tap);
		}
		.sec button > :global(svg) {
			opacity: 1;
		}
	}
	.ready-in {
		flex: 1;
		min-width: 0;
		padding-inline-end: var(--s-2);
		padding-bottom: var(--s-2);
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		border-bottom: 1px solid var(--ln);
		transition: background-color var(--dur-1) var(--ease-out);
	}
	.row:hover {
		background: var(--sf2);
	}
	.row.open {
		background: var(--accbg);
	}
	.hit {
		flex: 1;
		min-width: 0;
		min-height: var(--row-list);
		padding: var(--s-2);
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.hit:focus-visible {
		outline: 2px solid var(--acc);
		outline-offset: -2px;
	}
	.menu {
		flex: none;
		padding-inline-end: var(--s-1);
	}
	.total {
		margin: 0;
		padding: var(--s-3) var(--s-2) 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		font-variant-numeric: tabular-nums;
	}
	.removed {
		margin-top: var(--s-3);
	}
	.removed summary {
		min-height: var(--tap);
		display: flex;
		align-items: center;
		color: var(--ink2);
		font-size: var(--t-sm);
		cursor: pointer;
	}
	.removed ul {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.removed li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		border-bottom: 1px solid var(--ln);
	}
	@container order-list (max-width: 479.98px) {
		.cols {
			display: none;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.row,
		.grip,
		.sec button > :global(svg) {
			transition: none;
		}
	}
</style>
