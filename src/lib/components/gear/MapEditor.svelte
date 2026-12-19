<script lang="ts">
	// The booth map editor (docs/BOOTH-MAP-PLAN.md): the picture to drag boxes on, and the
	// panels to do everything the drag does with buttons (WCAG 2.5.7): arrow keys or Move buttons
	// for a picked box, "Connect to..." for a line. Nothing writes on a keystroke: Save sends the
	// whole map once. Undo steps back through every change, including Remove.
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { beforeNavigate } from '$app/navigation';
	import Notice from '#lib/components/content/Notice.svelte';
	import {
		ActionBar,
		Button,
		Field,
		ListRow,
		PageHeader,
		Sheet
	} from '#lib/components/ui/index.js';
	import {
		addBox,
		addLine,
		alignBoxes,
		boxAt,
		distributeBoxes,
		emptyHistory,
		moveBoxesBy,
		nudgeBoxes,
		numberCables,
		push,
		reconnectLine,
		redo,
		removeBoxes,
		removeLine,
		resizeBox,
		reverseLine,
		sameDraft,
		setBoxLabel,
		setBoxStatus,
		setBoxPlan,
		tidyLayout,
		undo,
		updateLine,
		type AlignEdge,
		type Draft,
		type History
	} from '#lib/gear-map-edit.js';
	import {
		boxName,
		cablesHref,
		kindAfterPortPick,
		portNamed,
		LINE_KIND_INFO,
		LINE_KINDS,
		MAP_LIMITS,
		GRID,
		lineWords,
		mapChecks,
		MAX_CHANNELS,
		PART_STATUSES,
		type GearPort,
		type PartStatus,
		type LineKind,
		type MapLine,
		type ViewBox
	} from '#lib/gear-map.js';
	import {
		GEAR_KIND_WORDS,
		gearHref,
		type GearJob,
		type GearKind,
		type GearState
	} from '#lib/gear.js';
	import { toast } from '#lib/toast.svelte.js';
	import MapCanvas from './MapCanvas.svelte';
	import PortPicker from './PortPicker.svelte';
	import MapSection from './MapSection.svelte';
	import MapShell from './MapShell.svelte';
	import SuggestionDone from './SuggestionDone.svelte';

	interface GearLite {
		id: string;
		name: string;
		kind: GearKind;
		job: GearJob | '';
		state: GearState;
		photo: string;
		room?: string;
	}

	let {
		id,
		initial,
		expected,
		gear,
		rooms,
		taken,
		ports = {},
		problems = {},
		serverMessage = null,
		suggestions = [],
		plans = []
	}: {
		/** Empty for a new map. */
		id: string;
		initial: Draft;
		/** The `updated_at` this copy was loaded at (the save's guard). */
		expected: string;
		gear: GearLite[];
		rooms: string[];
		/** Rooms that already have another map. */
		taken: string[];
		/** Each gear item's ports by gear id: boxes show them and lines pick from them. */
		ports?: Record<string, GearPort[]>;
		problems?: Partial<Record<'name' | 'room' | 'size' | 'boxes' | 'lines', string>>;
		serverMessage?: string | null;
		/** Open suggestions from the team about this map (first names only). */
		suggestions?: { id: string; at: string; who: string; message: string; part: string }[];
		/** This map's open plans, for the Plan select on a planned or retiring part. */
		plans?: { id: string; name: string }[];
	} = $props();
	const planOptions = $derived([
		{ value: '', label: 'No plan yet' },
		...plans.map((p) => ({ value: p.id, label: p.name }))
	]);

	let draft = $state<Draft>(untrack(() => structuredClone($state.snapshot(initial))));
	let baseline = $state<Draft>(untrack(() => structuredClone($state.snapshot(initial))));
	let guard = $state(untrack(() => expected));
	let history = $state<History>(emptyHistory());
	// The boxes picked: one shows its own controls, two or more get the group's.
	let sel = $state<string[]>([]);
	const picked = $derived(sel.length === 1 ? sel[0] : null);
	// A drag in progress draws here, free of the grid; the draft changes once, on drop.
	let live = $state<Draft | null>(null);
	let lifting = $state<string[]>([]);
	let pickedLine = $state<string | null>(null);
	let busy = $state(false);
	let canvas = $state<MapCanvas>();
	let open = $state(true);

	// The map's own fields are bound here and committed (one Undo step) when a field is left.
	let meta = $state(untrack(() => ({ name: initial.name, room: initial.room })));
	let size = $state(
		untrack(() => ({ width: String(initial.width), height: String(initial.height) }))
	);
	let labelText = $state('');
	let adding = $state('');

	const dirty = $derived(!sameDraft(draft, baseline) || (!id && !!draft.boxes.length));
	// This map's room first, then the other rooms, so a long list is not one heap.
	const gearOptions = $derived.by(() => {
		const here = draft.room.trim().toLowerCase();
		const inRoom = (g: GearLite) => !!here && (g.room ?? '').trim().toLowerCase() === here;
		const mine = unused.filter(inRoom);
		const rest = unused.filter((g) => !inRoom(g));
		return [
			...mine.map((g) => ({ value: g.id, label: g.name, group: `In ${draft.room.trim()}` })),
			...rest.map((g) => ({
				value: g.id,
				label: g.room ? `${g.name} (${g.room})` : g.name,
				...(here ? { group: 'Other rooms' } : {})
			}))
		];
	});
	const gearById = $derived(new Map(gear.map((g) => [g.id, g])));
	const unused = $derived(gear.filter((g) => !draft.boxes.some((b) => b.gearId === g.id)));
	const shown = $derived(live ?? draft);
	const view = $derived({
		width: shown.width,
		height: shown.height,
		lines: shown.lines,
		boxes: shown.boxes.map((b): ViewBox => {
			const g = b.gearId ? gearById.get(b.gearId) : undefined;
			return {
				...b,
				gear: g ? { name: g.name, kind: g.kind, job: g.job, state: g.state, photo: g.photo } : null,
				gone: !!b.gearId && !g
			};
		})
	});
	const byId = $derived(new Map(view.boxes.map((b) => [b.id, b])));
	const current = $derived(picked ? (byId.get(picked) ?? null) : null);
	const line = $derived(pickedLine ? (draft.lines.find((l) => l.id === pickedLine) ?? null) : null);
	const detailTitle = $derived(
		current ? boxName(current) : line ? 'Line' : sel.length > 1 ? `${sel.length} selected` : ''
	);
	const detailSubtitle = $derived.by(() => {
		if (sel.length > 1) return 'Drag one to move them all.';
		if (current)
			return current.gear
				? GEAR_KIND_WORDS[current.gear.kind]
				: current.gone
					? 'Retired item'
					: 'Label';
		if (!line) return '';
		const a = byId.get(line.from);
		const b = byId.get(line.to);
		return `${a ? boxName(a) : '?'} to ${b ? boxName(b) : '?'}`;
	});
	/** Things worth a second look, in plain words. They never block a save. */
	const checks = $derived(mapChecks({ boxes: view.boxes, lines: draft.lines }, ports));
	const portsOfBox = (boxId: string): GearPort[] => {
		const g = byId.get(boxId)?.gearId;
		return g ? (ports[g] ?? []) : [];
	};
	const untagged = $derived(draft.lines.filter((l) => !l.tag.trim()).length);
	function numberAll() {
		const r = numberCables(draft);
		if (!r.count) return;
		commit(r.draft);
		toast.show?.({
			tone: 'ok',
			message: `${r.count} ${r.count === 1 ? 'cable' : 'cables'} numbered. Undo takes the numbers off.`
		});
	}
	function tidyUp() {
		const next = tidyLayout($state.snapshot(draft) as Draft, ports);
		if (sameDraft(next, draft)) {
			toast.show?.({ tone: 'ok', message: 'The boxes are already where Tidy would put them.' });
			return;
		}
		commit(next);
		syncFields();
		toast.show?.({
			tone: 'ok',
			message:
				'Boxes tidied: sources on the left, outputs on the right. Undo puts them back. Nothing is saved until you press Save.'
		});
	}
	const roomTaken = $derived(taken.some((r) => r.toLowerCase() === meta.room.trim().toLowerCase()));

	function commit(next: Draft) {
		history = push(history, $state.snapshot(draft) as Draft);
		draft = next;
	}
	function syncFields() {
		meta = { name: draft.name, room: draft.room };
		size = { width: String(draft.width), height: String(draft.height) };
	}
	function dropGone() {
		sel = sel.filter((id) => draft.boxes.some((b) => b.id === id));
		if (pickedLine && !draft.lines.some((l) => l.id === pickedLine)) pickedLine = null;
	}
	function doUndo() {
		const u = undo(history, $state.snapshot(draft) as Draft);
		if (!u) return;
		history = u.history;
		draft = u.draft;
		dropGone();
		syncFields();
	}
	function doRedo() {
		const r = redo(history, $state.snapshot(draft) as Draft);
		if (!r) return;
		history = r.history;
		draft = r.draft;
		dropGone();
		syncFields();
	}
	function pickBox(boxId: string | null) {
		sel = boxId ? [boxId] : [];
		pickedLine = null;
		labelText = '';
	}
	function pickLine(lineId: string | null) {
		pickedLine = lineId;
		sel = [];
	}
	/** A click on a box: it alone, or with Shift, Ctrl or Cmd added to or taken from the picked. */
	function pick(id: string, e?: MouseEvent | KeyboardEvent) {
		// The click that ends a drag is not a pick: it would drop the rest of a group.
		if (justDragged) {
			justDragged = false;
			return;
		}
		if (e && (e.shiftKey || e.ctrlKey || e.metaKey)) {
			sel = sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id];
			pickedLine = null;
			return;
		}
		pickBox(id);
	}
	function selectMany(ids: string[], add: boolean) {
		sel = add ? [...new Set([...sel, ...ids])] : ids;
		pickedLine = null;
	}
	function commitMeta() {
		const w = Number(size.width);
		const h = Number(size.height);
		const next = {
			...draft,
			name: meta.name,
			room: meta.room,
			width: Number.isFinite(w) ? w : draft.width,
			height: Number.isFinite(h) ? h : draft.height
		};
		if (!sameDraft(next, draft)) commit(next);
	}

	// Adding
	function addGear() {
		if (!adding) return;
		const r = addBox(draft, { gearId: adding });
		adding = '';
		if (r) {
			commit(r.draft);
			pickBox(r.id);
		}
	}
	function addLabel() {
		const r = addBox(draft, { label: labelText });
		if (r) {
			commit(r.draft);
			pickBox(r.id);
		}
	}

	// Dragging a box (or the whole picked group). The pointer is captured, the boxes follow it
	// freely and lift, the lines redraw as they go, and the drop snaps to the grid as one Undo
	// step. Near the frame's edge the picture scrolls on its own.
	let drag: {
		id: string;
		ids: string[];
		start: Draft;
		p0: { x: number; y: number };
		sx: number;
		sy: number;
		x: number;
		y: number;
		moved: boolean;
	} | null = null;
	let justDragged = false;
	let raf = 0;
	function stopLoop() {
		if (raf) cancelAnimationFrame(raf);
		raf = 0;
	}
	function loop() {
		raf = 0;
		const at = drag?.moved ? drag : linkDrag;
		if (!at) return;
		if (canvas?.edgeScroll(at.x, at.y)) drag?.moved ? updateLive() : updateLink();
		raf = requestAnimationFrame(loop);
	}
	const startLoop = () => {
		if (!raf) raf = requestAnimationFrame(loop);
	};
	$effect(() => stopLoop);

	function down(e: PointerEvent, b: ViewBox) {
		justDragged = false;
		if (e.button || e.shiftKey || e.ctrlKey || e.metaKey) return;
		(e.currentTarget as Element).setPointerCapture(e.pointerId);
		drag = {
			id: b.id,
			ids: sel.includes(b.id) ? [...sel] : [b.id],
			start: $state.snapshot(draft) as Draft,
			p0: canvas?.pointToMap(e) ?? { x: b.x, y: b.y },
			sx: e.clientX,
			sy: e.clientY,
			x: e.clientX,
			y: e.clientY,
			moved: false
		};
	}
	function updateLive() {
		if (!drag?.moved) return;
		const p = canvas?.pointToMap({ clientX: drag.x, clientY: drag.y });
		if (p) live = moveBoxesBy(drag.start, drag.ids, p.x - drag.p0.x, p.y - drag.p0.y, false);
	}
	function move(e: PointerEvent) {
		if (!drag) return;
		drag.x = e.clientX;
		drag.y = e.clientY;
		if (!drag.moved) {
			if (Math.abs(e.clientX - drag.sx) + Math.abs(e.clientY - drag.sy) < 4) return;
			drag.moved = true;
			if (!sel.includes(drag.id)) pickBox(drag.id);
			lifting = drag.ids;
			startLoop();
		}
		updateLive();
	}
	function up(e: PointerEvent) {
		const d = drag;
		if (!d) return;
		cancelDrag();
		if (!d.moved) return;
		justDragged = true;
		const p = canvas?.pointToMap(e);
		if (!p) return;
		const next = moveBoxesBy(d.start, d.ids, p.x - d.p0.x, p.y - d.p0.y);
		if (!sameDraft(next, d.start)) commit(next);
	}
	function cancelDrag() {
		drag = null;
		live = null;
		lifting = [];
		stopLoop();
	}

	// Dragging a line out of the picked box's handle, or an end of the picked line onto another box
	let linking = $state<{ from: string; x: number; y: number } | null>(null);
	let linkDrag: {
		kind: 'new' | 'end';
		/** 'new': the box the line leaves. 'end': the box at the end that stays put. */
		from: string;
		line: string;
		end: 'from' | 'to';
		x: number;
		y: number;
	} | null = null;
	let connect = $state<{
		open: boolean;
		from: string;
		to: string;
		kind: LineKind;
		label: string;
		fromPort: string;
		toPort: string;
		/** The Type was set by hand in this sheet: picking a port no longer changes it. */
		byHand: boolean;
	}>({
		open: false,
		from: '',
		to: '',
		kind: 'audio',
		label: '',
		fromPort: '',
		toPort: '',
		byHand: false
	});
	// Lines whose Type a person set by hand this session: a port pick leaves those alone.
	const kindByHand = new Set<string>();
	function pickLinePort(l: MapLine, end: 'from' | 'to', name: string) {
		const mine = portNamed(portsOfBox(end === 'from' ? l.from : l.to), name, end);
		const other = portNamed(
			portsOfBox(end === 'from' ? l.to : l.from),
			end === 'from' ? l.toPort : l.fromPort,
			end === 'from' ? 'to' : 'from'
		);
		const kind = kindAfterPortPick(l.kind, kindByHand.has(l.id), mine, other);
		commit(
			updateLine(draft, l.id, { [end === 'from' ? 'fromPort' : 'toPort']: name, kind } as Partial<
				Pick<MapLine, 'fromPort' | 'toPort' | 'kind'>
			>)
		);
	}
	function pickConnectPort(end: 'from' | 'to', name: string) {
		const mine = portNamed(portsOfBox(end === 'from' ? connect.from : connect.to), name, end);
		const other = portNamed(
			portsOfBox(end === 'from' ? connect.to : connect.from),
			end === 'from' ? connect.toPort : connect.fromPort,
			end === 'from' ? 'to' : 'from'
		);
		if (end === 'from') connect.fromPort = name;
		else connect.toPort = name;
		connect.kind = kindAfterPortPick(connect.kind, connect.byHand, mine, other);
	}
	function startLink(e: PointerEvent, next: NonNullable<typeof linkDrag>) {
		(e.currentTarget as Element).setPointerCapture(e.pointerId);
		linkDrag = { ...next, x: e.clientX, y: e.clientY };
		updateLink();
		startLoop();
	}
	function handleDown(e: PointerEvent, b: ViewBox) {
		startLink(e, { kind: 'new', from: b.id, line: '', end: 'to', x: 0, y: 0 });
	}
	function endDown(e: PointerEvent, l: MapLine, end: 'from' | 'to') {
		startLink(e, {
			kind: 'end',
			from: end === 'from' ? l.to : l.from,
			line: l.id,
			end,
			x: 0,
			y: 0
		});
	}
	function updateLink() {
		const p = linkDrag && canvas?.pointToMap({ clientX: linkDrag.x, clientY: linkDrag.y });
		if (linkDrag && p) linking = { from: linkDrag.from, ...p };
	}
	function handleMove(e: PointerEvent) {
		if (!linkDrag) return;
		linkDrag.x = e.clientX;
		linkDrag.y = e.clientY;
		updateLink();
	}
	function handleUp(e: PointerEvent) {
		const d = linkDrag;
		if (!d) return;
		linkDrag = null;
		linking = null;
		stopLoop();
		const p = canvas?.pointToMap(e);
		const target = p ? boxAt(draft, p.x, p.y) : null;
		if (!target) return;
		if (d.kind === 'new') {
			if (target.id !== d.from) openConnect(d.from, target.id);
			return;
		}
		const next = reconnectLine(draft, d.line, d.end, target.id);
		if (next) commit(next);
		else
			toast.show?.({
				tone: 'info',
				message: 'That line cannot go there. It would join a box to itself or repeat a line.'
			});
	}
	function openConnect(from: string, to = '') {
		connect = {
			open: true,
			from,
			to,
			kind: 'audio',
			label: '',
			fromPort: '',
			toPort: '',
			byHand: false
		};
	}
	const connectProblem = $derived.by(() => {
		if (!connect.to) return 'Pick where it goes.';
		if (
			draft.lines.some(
				(l) => l.from === connect.from && l.to === connect.to && l.kind === connect.kind
			)
		)
			return 'That line is already on the map.';
		return '';
	});
	function addConnect() {
		if (connectProblem) return;
		const r = addLine(draft, connect.from, connect.to, connect.kind, connect.label);
		if (!r) return;
		commit(
			connect.fromPort || connect.toPort
				? updateLine(r.draft, r.id, { fromPort: connect.fromPort, toPort: connect.toPort })
				: r.draft
		);
		connect.open = false;
		pickLine(r.id);
	}

	/** Arrow keys on a box: the whole picked group when the box is in it, else just that box. */
	function key(e: KeyboardEvent, b: ViewBox) {
		const step = e.shiftKey ? 5 : 1;
		const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
			e.key
		];
		if (!d) return;
		e.preventDefault();
		if (!sel.includes(b.id)) pickBox(b.id);
		commit(nudgeBoxes(draft, sel, d[0] * step, d[1] * step));
	}
	function nudge(dx: number, dy: number) {
		if (sel.length) commit(nudgeBoxes(draft, sel, dx, dy));
	}
	function align(edge: AlignEdge) {
		commit(alignBoxes(draft, sel, edge));
	}
	function spread(axis: 'x' | 'y') {
		commit(distributeBoxes(draft, sel, axis));
	}
	function removePicked() {
		if (!sel.length) return;
		const n = sel.length;
		commit(removeBoxes(draft, sel));
		toast.show?.({
			tone: 'ok',
			message:
				n > 1
					? `${n} boxes taken off the map. Undo brings them back.`
					: 'Taken off the map. Undo brings it back.'
		});
		pickBox(null);
	}

	/** Keys for the editor: undo and redo anywhere but a field; select all, Delete and Escape when
	 *  the canvas (or nothing) has focus. Arrow keys are on the box itself. */
	function editorKey(e: KeyboardEvent) {
		if (connect.open || e.defaultPrevented) return;
		const t = e.target as Element | null;
		if (t?.closest?.('input, textarea, select, [contenteditable], dialog, [role="dialog"]')) return;
		const mod = e.ctrlKey || e.metaKey;
		const k = e.key.toLowerCase();
		if (mod && k === 'z') {
			e.preventDefault();
			if (e.shiftKey) doRedo();
			else doUndo();
			return;
		}
		if (mod && k === 'y') {
			e.preventDefault();
			doRedo();
			return;
		}
		if (e.key === 'Escape' && (drag?.moved || linkDrag)) {
			cancelDrag();
			linkDrag = null;
			linking = null;
			return;
		}
		if (!t?.closest?.('[data-map-canvas]') && t !== document.body) return;
		if (mod && k === 'a') {
			e.preventDefault();
			sel = draft.boxes.map((b) => b.id);
			pickedLine = null;
		} else if ((e.key === 'Delete' || e.key === 'Backspace') && sel.length) {
			e.preventDefault();
			removePicked();
		} else if (e.key === 'Escape' && (sel.length || pickedLine)) {
			pickBox(null);
		}
	}

	beforeNavigate(() => {});
	function leaving(e: BeforeUnloadEvent) {
		if (dirty) e.preventDefault();
	}
	const partKnown = (p: string) =>
		draft.boxes.some((b) => b.id === p) || draft.lines.some((l) => l.id === p);
	const partName = (p: string) => {
		const b = byId.get(p);
		if (b) return boxName(b);
		const l = draft.lines.find((x) => x.id === p);
		const a = l ? byId.get(l.from) : undefined;
		const z = l ? byId.get(l.to) : undefined;
		return l && a && z ? `${boxName(a)} to ${boxName(z)}` : 'a part that is gone';
	};
	function showPart(p: string) {
		if (draft.boxes.some((b) => b.id === p)) pickBox(p);
		else pickLine(p);
	}
	const statusOptions = PART_STATUSES.map((s) => ({
		value: s,
		label:
			s === 'installed'
				? 'Installed'
				: s === 'planned'
					? 'Planned (not in yet)'
					: 'Retiring (going)'
	}));
	const kindOptions = LINE_KINDS.map((k) => ({ value: k, label: LINE_KIND_INFO[k].word }));
</script>

<svelte:window onbeforeunload={leaving} onkeydown={editorKey} />

<div class="adm-col">
	<PageHeader
		title={id ? draft.name || draft.room || 'Booth map' : 'New booth map'}
		status={id && draft.name ? draft.room : undefined}
		back={{ href: '/my/gear/map?view=manage', label: 'Booth maps' }}
		lede="Drag boxes into place, or pick one and use the buttons or arrow keys."
	/>
	{#if serverMessage}<Notice>{serverMessage}</Notice>{/if}
	{#if problems.boxes || problems.lines || problems.size}
		<Notice>{problems.boxes ?? problems.lines ?? problems.size}</Notice>
	{/if}

	<MapShell
		bind:open
		picked={!!current || !!line || sel.length > 1}
		label="Map editor"
		homeTitle="This map"
		{detailTitle}
		{detailSubtitle}
		narrow="inline"
		reserve="5.5rem"
		onclear={() => pickBox(null)}
	>
		{#snippet tools()}
			<Button variant="secondary" size="sm" onclick={doUndo} disabled={!history.past.length}>
				Undo
			</Button>
			<Button variant="secondary" size="sm" onclick={doRedo} disabled={!history.future.length}>
				Redo
			</Button>
			<Button variant="secondary" size="sm" onclick={numberAll} disabled={!untagged}>
				Number the cables
			</Button>
			<Button variant="secondary" size="sm" onclick={tidyUp} disabled={!draft.lines.length}>
				Tidy
			</Button>
			{#if id && !dirty}
				<Button variant="secondary" size="sm" href={cablesHref(id)}>Cable schedule</Button>
			{:else if id}
				<Button variant="secondary" size="sm" disabled title="Save first, then open the schedule">
					Cable schedule
				</Button>
			{/if}
			{#if sel.length > 1}
				<!-- The buttons that do what dragging to line up would (WCAG 2.5.7). -->
				<span class="aligns" role="group" aria-label="Line up the picked boxes">
					<Button variant="secondary" size="sm" onclick={() => align('left')}>Align left</Button>
					<Button variant="secondary" size="sm" onclick={() => align('center')}>
						Align centre
					</Button>
					<Button variant="secondary" size="sm" onclick={() => align('right')}>Align right</Button>
					<Button variant="secondary" size="sm" onclick={() => align('top')}>Align top</Button>
					<Button variant="secondary" size="sm" onclick={() => align('middle')}>
						Align middle
					</Button>
					<Button variant="secondary" size="sm" onclick={() => align('bottom')}>
						Align bottom
					</Button>
					<Button
						variant="secondary"
						size="sm"
						onclick={() => spread('x')}
						disabled={sel.length < 3}
					>
						Space across
					</Button>
					<Button
						variant="secondary"
						size="sm"
						onclick={() => spread('y')}
						disabled={sel.length < 3}
					>
						Space down
					</Button>
				</span>
			{/if}
			<span class="hint">
				{draft.boxes.length} of {MAP_LIMITS.boxes} boxes, {draft.lines.length} lines
			</span>
		{/snippet}
		{#snippet stage(wide: boolean)}
			<MapCanvas
				bind:this={canvas}
				map={view}
				{picked}
				selected={sel}
				{lifting}
				{ports}
				{pickedLine}
				editing
				fill={wide}
				{linking}
				onpick={pick}
				onlinepick={(l) => pickLine(l)}
				onclear={() => pickBox(null)}
				onselect={selectMany}
				onboxdown={down}
				onboxmove={move}
				onboxup={up}
				onboxcancel={cancelDrag}
				onboxkey={key}
				onhandledown={handleDown}
				onenddown={endDown}
				onhandlemove={handleMove}
				onhandleup={handleUp}
			/>
		{/snippet}

		{#snippet home()}
			<MapSection title="Name, room and size">
				<Field
					label="Name"
					id="map-name"
					maxlength={MAP_LIMITS.name}
					error={problems.name}
					bind:value={meta.name}
					onchange={commitMeta}
				/>
				<Field
					label="Room"
					id="map-room"
					list="map-rooms"
					maxlength={MAP_LIMITS.room}
					hint={roomTaken
						? 'That room already has a map. Edit that one instead.'
						: 'One map for each room.'}
					error={problems.room}
					bind:value={meta.room}
					onchange={commitMeta}
				/>
				<datalist id="map-rooms">
					{#each rooms as r (r)}<option value={r}></option>{/each}
				</datalist>
				<div class="two">
					<Field
						label="Width"
						id="map-w"
						type="number"
						min={MAP_LIMITS.minSize}
						max={MAP_LIMITS.maxSize}
						step={GRID}
						bind:value={size.width}
						onchange={commitMeta}
					/>
					<Field
						label="Height"
						id="map-h"
						type="number"
						min={MAP_LIMITS.minSize}
						max={MAP_LIMITS.maxSize}
						step={GRID}
						bind:value={size.height}
						onchange={commitMeta}
					/>
				</div>
			</MapSection>
			<MapSection title="Add a box">
				<Field
					label="A gear item"
					id="map-add-gear"
					type="select"
					options={[
						{ value: '', label: unused.length ? 'Pick one to add' : 'Every item is on the map' },
						...gearOptions
					]}
					bind:value={adding}
					onchange={addGear}
				/>
				<div class="row">
					<Field
						label="Or a plain label"
						id="map-add-label"
						maxlength={MAP_LIMITS.label}
						placeholder="For example: Wall plate"
						bind:value={labelText}
						onkeydown={(e: KeyboardEvent) => {
							// Enter adds the label, as anyone typing a name expects.
							if (e.key === 'Enter' && labelText.trim()) {
								e.preventDefault();
								addLabel();
							}
						}}
					/>
					<Button variant="secondary" onclick={addLabel} disabled={!labelText.trim()}>Add</Button>
				</div>
			</MapSection>
			{#if suggestions.length}
				<MapSection title="Suggestions" figure={suggestions.length} flush>
					<ul class="ui-list">
						{#each suggestions as s (s.id)}
							<ListRow
								title={s.message}
								meta="{s.who}{s.part ? ' · ' + partName(s.part) : ''}"
								size="dense"
							>
								{#snippet trailing()}
									<span class="row">
										{#if s.part && partKnown(s.part)}
											<Button variant="quiet" size="sm" onclick={() => showPart(s.part)}>
												Show it
											</Button>
										{/if}
										<SuggestionDone mapId={id} suggestionId={s.id} />
									</span>
								{/snippet}
							</ListRow>
						{/each}
					</ul>
				</MapSection>
			{/if}
			<MapSection title="Things to check" figure={checks.length} flush>
				{#if checks.length}
					<ul class="ui-list">
						{#each checks as c, i (i)}
							<ListRow title={c.text} size="dense">
								{#snippet trailing()}
									<Button variant="quiet" size="sm" onclick={() => showPart(c.box ?? c.line ?? '')}>
										Show it
									</Button>
								{/snippet}
							</ListRow>
						{/each}
					</ul>
				{:else}
					<p class="none">Nothing to check. These are only hints: Save works either way.</p>
				{/if}
			</MapSection>
			<MapSection title="Lines" figure={draft.lines.length} flush>
				{#if draft.lines.length}
					<ul class="ui-list">
						{#each draft.lines as l (l.id)}
							<ListRow
								title="{byId.get(l.from) ? boxName(byId.get(l.from)!) : '?'} to {byId.get(l.to)
									? boxName(byId.get(l.to)!)
									: '?'}"
								meta={lineWords(l.kind, l.label, l.channels ?? 1)}
								size="dense"
								selected={pickedLine === l.id}
								onclick={() => pickLine(l.id)}
							/>
						{/each}
					</ul>
				{:else}
					<p class="none">No lines yet. Pick a box and choose "Connect to...".</p>
				{/if}
			</MapSection>
		{/snippet}

		{#snippet detail()}
			{#if current}
				<div class="pane">
					{#if !current.gearId}
						<Field
							label="Label"
							id="box-label"
							maxlength={MAP_LIMITS.label}
							value={current.label}
							onchange={(e) =>
								commit(setBoxLabel(draft, current.id, (e.currentTarget as HTMLInputElement).value))}
						/>
					{/if}
					<Field
						label="Status"
						id="box-status"
						type="select"
						options={statusOptions}
						value={current.status}
						onchange={(e) =>
							commit(
								setBoxStatus(
									draft,
									current.id,
									(e.currentTarget as HTMLInputElement).value as PartStatus
								)
							)}
					/>
					{#if current.status !== 'installed' && plans.length}
						<Field
							label="Plan"
							id="box-plan"
							type="select"
							options={planOptions}
							value={current.planId ?? ''}
							onchange={(e) =>
								commit(setBoxPlan(draft, current.id, (e.currentTarget as HTMLInputElement).value))}
						/>
					{/if}
					<div class="moves" role="group" aria-label="Move this box one step">
						<Button variant="secondary" size="sm" onclick={() => nudge(-1, 0)}>Left</Button>
						<Button variant="secondary" size="sm" onclick={() => nudge(0, -1)}>Up</Button>
						<Button variant="secondary" size="sm" onclick={() => nudge(0, 1)}>Down</Button>
						<Button variant="secondary" size="sm" onclick={() => nudge(1, 0)}>Right</Button>
						<Button
							variant="secondary"
							size="sm"
							onclick={() => picked && commit(resizeBox(draft, picked, -1))}
						>
							Narrower
						</Button>
						<Button
							variant="secondary"
							size="sm"
							onclick={() => picked && commit(resizeBox(draft, picked, 1))}
						>
							Wider
						</Button>
					</div>
					<div class="row">
						<Button variant="secondary" icon="route" onclick={() => openConnect(current.id)}>
							Connect to...
						</Button>
						{#if current.gearId && !current.gone}
							<Button variant="quiet" href={gearHref(current.gearId)}>Open gear card</Button>
						{/if}
						<Button variant="quiet" onclick={removePicked}>Take off the map</Button>
					</div>
				</div>
			{:else if sel.length > 1}
				<div class="pane">
					<p class="meta">
						{sel.length} boxes picked. Drag one to move them all, or use the buttons. The line up buttons
						are above the picture.
					</p>
					<div class="moves" role="group" aria-label="Move these boxes one step">
						<Button variant="secondary" size="sm" onclick={() => nudge(-1, 0)}>Left</Button>
						<Button variant="secondary" size="sm" onclick={() => nudge(0, -1)}>Up</Button>
						<Button variant="secondary" size="sm" onclick={() => nudge(0, 1)}>Down</Button>
						<Button variant="secondary" size="sm" onclick={() => nudge(1, 0)}>Right</Button>
					</div>
					<div class="row">
						<Button variant="quiet" onclick={removePicked}>Take {sel.length} off the map</Button>
						<Button variant="quiet" onclick={() => pickBox(null)}>Pick none</Button>
					</div>
				</div>
			{:else if line}
				<div class="pane">
					<Field
						label="Status"
						id="line-status"
						type="select"
						options={statusOptions}
						value={line.status}
						onchange={(e) =>
							commit(
								updateLine(draft, line.id, {
									status: (e.currentTarget as HTMLInputElement).value as PartStatus
								})
							)}
					/>
					{#if line.status !== 'installed' && plans.length}
						<Field
							label="Plan"
							id="line-plan"
							type="select"
							options={planOptions}
							value={line.planId ?? ''}
							onchange={(e) =>
								commit(
									updateLine(draft, line.id, {
										planId: (e.currentTarget as HTMLInputElement).value
									})
								)}
						/>
					{/if}
					<div class="two">
						<PortPicker
							label="Leaves from"
							id="line-from-port"
							end="from"
							kind={line.kind}
							ports={portsOfBox(line.from)}
							placeholder="Out 2, program"
							value={line.fromPort}
							onchange={(v) => pickLinePort(line, 'from', v)}
						/>
						<PortPicker
							label="Plugs into"
							id="line-to-port"
							end="to"
							kind={line.kind}
							ports={portsOfBox(line.to)}
							placeholder="In 3"
							value={line.toPort}
							onchange={(v) => pickLinePort(line, 'to', v)}
						/>
					</div>
					<Field
						label="Cable tag"
						id="line-tag"
						maxlength={MAP_LIMITS.tag}
						placeholder="For example: white tag"
						value={line.tag}
						onchange={(e) =>
							commit(
								updateLine(draft, line.id, { tag: (e.currentTarget as HTMLInputElement).value })
							)}
					/>
					<Field
						label="Type"
						id="line-kind"
						type="select"
						options={kindOptions}
						value={line.kind}
						onchange={(e) => {
							kindByHand.add(line.id);
							commit(
								updateLine(draft, line.id, {
									kind: (e.currentTarget as HTMLInputElement).value as LineKind
								})
							);
						}}
					/>
					<Field
						label="Label"
						id="line-label"
						maxlength={MAP_LIMITS.lineLabel}
						placeholder="For example: Ch 1-16"
						value={line.label}
						onchange={(e) =>
							commit(
								updateLine(draft, line.id, { label: (e.currentTarget as HTMLInputElement).value })
							)}
					/>
					<Field
						label="Channels"
						id="line-channels"
						type="number"
						min={1}
						max={MAX_CHANNELS}
						step={1}
						hint="More than 1 draws a thicker line marked with the count (a snake or multicore)."
						value={String(line.channels ?? 1)}
						onchange={(e) => {
							const n = Math.round(Number((e.currentTarget as HTMLInputElement).value));
							commit(
								updateLine(draft, line.id, {
									channels: Number.isFinite(n) ? Math.min(MAX_CHANNELS, Math.max(1, n)) : 1
								})
							);
						}}
					/>
					<Field
						label="Show as jump tags"
						id="line-jump"
						type="checkbox"
						hint="Two short stubs with tags (to Router, from Desk) instead of a long run."
						checked={line.display === 'jump'}
						onchange={(e) =>
							commit(
								updateLine(draft, line.id, {
									display: (e.currentTarget as HTMLInputElement).checked ? 'jump' : 'line'
								})
							)}
					/>
					<div class="row">
						<Button variant="secondary" onclick={() => commit(reverseLine(draft, line.id))}>
							Turn it round
						</Button>
						<Button
							variant="quiet"
							onclick={() => {
								commit(removeLine(draft, line.id));
								pickLine(null);
							}}
						>
							Remove line
						</Button>
					</div>
				</div>
			{/if}
		{/snippet}
	</MapShell>
</div>

<form
	id="map-form"
	method="post"
	action="?/save"
	use:enhance={() => {
		busy = true;
		return async ({ result, update }) => {
			busy = false;
			if (result.type === 'success' && result.data?.updatedAt) {
				guard = String(result.data.updatedAt);
				baseline = structuredClone($state.snapshot(draft)) as Draft;
				history = emptyHistory();
				toast.show?.({ tone: 'ok', message: 'Map saved.' });
				return;
			}
			if (result.type === 'redirect') {
				// A first save sends the page to the saved map: this copy is the baseline, so the
				// leave warning stays quiet and the page remounts clean from the loaded map.
				baseline = structuredClone($state.snapshot(draft)) as Draft;
				history = emptyHistory();
				toast.show?.({ tone: 'ok', message: 'Map saved.' });
			}
			await update({ reset: false });
		};
	}}
>
	<input type="hidden" name="map" value={JSON.stringify(draft)} />
	<input type="hidden" name="expected" value={guard} />
</form>

<ActionBar
	note={dirty ? 'Unsaved changes' : ''}
	primary={{
		label: 'Save map',
		icon: 'check',
		type: 'submit',
		form: 'map-form',
		busy,
		busyLabel: 'Saving',
		disabled: id ? !dirty : !draft.boxes.length || !draft.name.trim() || !draft.room.trim(),
		disabledReason: id ? 'Nothing has changed.' : 'Add a name, a room and a box first.'
	}}
/>

<Sheet
	bind:open={connect.open}
	title="Connect to..."
	subtitle={byId.get(connect.from) ? `From ${boxName(byId.get(connect.from)!)}` : ''}
	side="right"
>
	<Field
		label="Where does it go?"
		id="connect-to"
		type="select"
		options={[
			{ value: '', label: 'Pick a box' },
			...view.boxes
				.filter((b) => b.id !== connect.from)
				.map((b) => ({ value: b.id, label: boxName(b) }))
		]}
		bind:value={connect.to}
		onchange={() => (connect.toPort = '')}
	/>
	{#if portsOfBox(connect.from).length || (connect.to && portsOfBox(connect.to).length)}
		<div class="two">
			<PortPicker
				label="Leaves from"
				id="connect-from-port"
				end="from"
				kind={connect.kind}
				ports={portsOfBox(connect.from)}
				placeholder="Out 2, program"
				value={connect.fromPort}
				onchange={(v) => pickConnectPort('from', v)}
			/>
			<PortPicker
				label="Plugs into"
				id="connect-to-port"
				end="to"
				kind={connect.kind}
				ports={connect.to ? portsOfBox(connect.to) : []}
				placeholder="In 3"
				value={connect.toPort}
				onchange={(v) => pickConnectPort('to', v)}
			/>
		</div>
	{/if}
	<Field
		label="Type"
		id="connect-kind"
		type="select"
		options={kindOptions}
		bind:value={connect.kind}
		onchange={() => (connect.byHand = true)}
	/>
	<Field
		label="Label"
		id="connect-label"
		maxlength={MAP_LIMITS.lineLabel}
		placeholder="For example: Ch 1-16"
		bind:value={connect.label}
	/>
	{#if connect.to && connectProblem}<p class="meta">{connectProblem}</p>{/if}
	<Button full size="lg" onclick={addConnect} disabled={!!connectProblem}>Add line</Button>
</Sheet>

<style>
	.pane {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		padding: var(--s-4);
	}
	.hint,
	.meta,
	.none {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.none {
		padding: var(--s-4) var(--card-pad);
	}
	.two {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--s-3);
	}
	.aligns {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.row,
	.moves {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--s-2);
	}
</style>
