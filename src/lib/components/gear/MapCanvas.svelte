<script lang="ts">
	// The picture of a booth map, shared by the viewer and the editor (docs/BOOTH-MAP-PLAN.md):
	// the zoom bar, the line key and the SVG in a scrolling frame. Plain SVG, no library. A box
	// is a button. In the editor (`editing`) a box also drags and moves with the arrow keys, and
	// the picked box shows a handle to drag a line out of; the editor owns what those do.
	// Planned and retiring parts carry a word and a pattern (never colour alone, never amber, which
	// is "Watch it"). A trace lights one path and draws it along; the rest dims.
	import { tick, untrack } from 'svelte';
	import { IconButton } from '#lib/components/ui/index.js';
	import { GEAR_ICON_PATHS } from '#lib/gear-icons.js';
	import {
		boxName,
		cableWords,
		GRID,
		LINE_KIND_INFO,
		LINE_KINDS,
		lineWords,
		routeLines,
		socketFor,
		STATUS_WORD,
		withPorts,
		type GearPort,
		type MapLine,
		type PortedBox,
		type ViewBox
	} from '#lib/gear-map.js';
	import { portSummary } from '#lib/gear-ports.js';
	import { GEAR_KIND_WORDS } from '#lib/gear.js';
	import type { GearPhoto } from '#lib/server/gear.js';

	let {
		map,
		picked = null,
		pickedLine = null,
		lit = null,
		photos = {},
		ports = {},
		editing = false,
		linking = null,
		fill = false,
		still = false,
		selected = [],
		lifting = [],
		onpick,
		onlinepick,
		onclear,
		onselect,
		onboxdown,
		onboxmove,
		onboxup,
		onboxcancel,
		onboxkey,
		onhandledown,
		onenddown,
		onhandlemove,
		onhandleup
	}: {
		map: { width: number; height: number; boxes: ViewBox[]; lines: MapLine[] };
		picked?: string | null;
		pickedLine?: string | null;
		/** The trace: only these boxes and lines are at full strength, the rest dim. */
		lit?: { boxes: Set<string>; lines: Set<string> } | null;
		/** Library photos by the `media:<id>` a gear item holds. */
		photos?: Record<string, GearPhoto>;
		/** Each gear item's ports by gear id: a box whose gear has ports grows to show them. */
		ports?: Record<string, GearPort[]>;
		editing?: boolean;
		/** A line being dragged out of a box, to the point (x, y) in map units. */
		linking?: { from: string; x: number; y: number } | null;
		/** Fill the parent's height (the map screens): the picture then fits both ways and sits in
		 *  the middle. Off (a printed sheet), it fits the width and is as tall as it needs. */
		fill?: boolean;
		/** A picture to read, never to zoom (the plan sheet): no fit and zoom buttons. */
		still?: boolean;
		/** Boxes in the editor's selection (more than one may be picked). */
		selected?: string[];
		/** Boxes being dragged now: they wear the lift style. */
		lifting?: string[];
		/** A box was chosen; the event says whether Shift, Ctrl or Cmd was held (add or remove). */
		onpick?: (id: string, e?: MouseEvent | KeyboardEvent) => void;
		onlinepick?: (id: string) => void;
		/** A click on empty canvas, no drag. */
		onclear?: () => void;
		/** A selection rectangle was drawn round these boxes (`add`: Ctrl or Cmd, keep the rest). */
		onselect?: (ids: string[], add: boolean) => void;
		onboxdown?: (e: PointerEvent, box: ViewBox) => void;
		onboxmove?: (e: PointerEvent, box: ViewBox) => void;
		onboxup?: (e: PointerEvent, box: ViewBox) => void;
		onboxcancel?: (e: PointerEvent, box: ViewBox) => void;
		onboxkey?: (e: KeyboardEvent, box: ViewBox) => void;
		onhandledown?: (e: PointerEvent, box: ViewBox) => void;
		/** The end of the picked line ('from' or 'to') was grabbed, to move it to another box. */
		onenddown?: (e: PointerEvent, line: MapLine, end: 'from' | 'to') => void;
		onhandlemove?: (e: PointerEvent) => void;
		onhandleup?: (e: PointerEvent) => void;
	} = $props();

	let svg = $state<SVGSVGElement>();
	let frame = $state<HTMLDivElement>();
	let viewport = $state(0);
	let viewportH = $state(0);
	let zoom = $state(1);
	/** Resize without the easing, so a zoom keeps the point under the pointer exactly. */
	let instant = $state(false);
	let spaceDown = $state(false);
	let panning = $state(false);
	let hovering = false;
	let marquee = $state<{ x: number; y: number; w: number; h: number } | null>(null);
	/** The part of the map the frame shows, in map units (null until measured). */
	let vis = $state<{ x: number; y: number; w: number; h: number } | null>(null);
	let miniDrag = false;
	const chosen = $derived(new Set(selected));
	const lifted = $derived(new Set(lifting));
	/** Boxes as drawn: a box whose gear has ports is tall enough to show a row for each. */
	const boxes = $derived(withPorts(map.boxes, (b) => (b.gearId ? ports[b.gearId] : undefined)));

	// The picture starts fitted to its box (a phone sees the whole thing at once): to the width,
	// and when it fills a panel to the height too, clear of the controls along the bottom edge.
	const BAND = 56;
	// What is drawn: the whole map while editing (there has to be room to drag into), otherwise
	// just the part that holds boxes, with a margin, so a small drawing on a large map is not a
	// speck in an empty frame. Reading a map may also scale it up a little to use the panel.
	const view = $derived.by(() => {
		const whole = { x: 0, y: 0, w: map.width, h: map.height };
		if (editing || !boxes.length) return whole;
		const pad = GRID * 2;
		const x0 = Math.max(0, Math.min(...boxes.map((b) => b.x)) - pad);
		const y0 = Math.max(0, Math.min(...boxes.map((b) => b.y)) - pad);
		const x1 = Math.min(map.width, Math.max(...boxes.map((b) => b.x + b.w)) + pad);
		const y1 = Math.min(map.height, Math.max(...boxes.map((b) => b.y + b.h)) + pad);
		return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : whole;
	});
	/**
	 * While editing the canvas is the whole map, but "Fit" and the first view fit the boxes (plus a
	 * margin), so two boxes on a large canvas are readable. Taken at the first view, on Fit and when
	 * the first box is added: never while a drag moves boxes, or the scale would jump under the hand.
	 */
	let fitBox = $state<{ x: number; y: number; w: number; h: number } | null>(null);
	function boxesBounds() {
		if (!boxes.length) return null;
		const pad = GRID * 2;
		const x0 = Math.max(0, Math.min(...boxes.map((b) => b.x)) - pad);
		const y0 = Math.max(0, Math.min(...boxes.map((b) => b.y)) - pad);
		const x1 = Math.min(map.width, Math.max(...boxes.map((b) => b.x + b.w)) + pad);
		const y1 = Math.min(map.height, Math.max(...boxes.map((b) => b.y + b.h)) + pad);
		return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
	}
	const fit = $derived.by(() => {
		if (!viewport) return 1;
		const t = editing && fitBox ? fitBox : view;
		const w = viewport / t.w;
		const h = fill && viewportH > BAND * 3 ? (viewportH - BAND) / t.h : Infinity;
		return Math.min(editing || !fill ? 1 : 1.5, w, h);
	});
	// The first view (once the frame is measured) and the first box on an empty map take a fit.
	let fitted = false;
	let hadBoxes = false;
	$effect(() => {
		const has = boxes.length > 0;
		const measured = viewport > 0;
		if (!editing || !measured) return;
		if (!fitted || (has && !hadBoxes)) {
			fitted = true;
			untrack(() => refit());
		}
		hadBoxes = has;
	});
	async function refit() {
		fitBox = boxesBounds();
		zoom = 1;
		touched = false;
		await tick();
		centreMap(fitBox ?? view);
	}
	const scale = $derived(fit * zoom);

	// Room to move: empty canvas round the drawing, so it can always be dragged or scrolled about,
	// even when it fits the frame (half the frame each way). Below 1024px the frame is as tall as
	// the picture, so the room is sideways only there.
	const padX = $derived(still ? 0 : Math.round(viewport / 2));
	const padY = $derived(still || !fill ? 0 : Math.round(viewportH / 2));
	/** Where the drawing's top left sits in the frame's scroll area, worked out from the layout
	 *  (not measured, so a size change still easing does not throw it off). */
	function svgOrigin() {
		const w = view.w * scale;
		const h = view.h * scale;
		const cw = frame?.clientWidth ?? 0;
		const ch = frame?.clientHeight ?? 0;
		return {
			x: padX + (Math.max(cw, w) - w) / 2,
			y: padY + ((fill ? Math.max(ch, h) : h) - h) / 2
		};
	}
	// Until someone moves the picture, it stays centred as the frame or the fit changes.
	let touched = $state(false);
	let placed = { l: -1, t: -1 };
	/** Scrolls so the middle of `t` (map units) is the middle of the frame, clear of the controls. */
	function centreMap(t: { x: number; y: number; w: number; h: number }) {
		if (!frame) return;
		const o = svgOrigin();
		frame.scrollTo({
			left: o.x + (t.x + t.w / 2 - view.x) * scale - frame.clientWidth / 2,
			top: o.y + (t.y + t.h / 2 - view.y) * scale - (frame.clientHeight - (fill ? BAND : 0)) / 2,
			behavior: 'instant'
		});
		placed = { l: frame.scrollLeft, t: frame.scrollTop };
		measure();
	}
	function scrolled() {
		if (
			!touched &&
			frame &&
			(Math.abs(frame.scrollLeft - placed.l) > 2 || Math.abs(frame.scrollTop - placed.t) > 2)
		)
			touched = true;
		measure();
	}
	$effect(() => {
		void [scale, padX, padY, viewport, viewportH, view.x, view.y, view.w, view.h];
		if (still || !frame || !viewport) return;
		tick().then(() => {
			if (!touched) centreMap(editing && fitBox ? fitBox : view);
		});
	});

	/** A pointer position in map units. */
	export function pointToMap(e: { clientX: number; clientY: number }): { x: number; y: number } {
		const r = svg?.getBoundingClientRect();
		if (!r || !r.width) return { x: 0, y: 0 };
		return {
			x: view.x + ((e.clientX - r.left) / r.width) * view.w,
			y: view.y + ((e.clientY - r.top) / r.height) * view.h
		};
	}
	/** Screen pixels for one map unit. */
	export const pixelsPerUnit = () => scale;

	const byId = $derived(new Map(boxes.map((b) => [b.id, b])));
	/** Every line routed together: spread attach points, lanes, jump stubs and label places. */
	const routes = $derived(routeLines(boxes, map.lines));
	const used = $derived(LINE_KINDS.filter((k) => map.lines.some((l) => l.kind === k)));
	const clampZoom = (z: number) => Math.min(4, Math.max(0.5, Math.round(z * 100) / 100));

	/** Zooms to `next`, keeping the point under (cx, cy) fixed by moving the scroll. With no point
	 *  it is the middle of the frame. */
	async function zoomTo(next: number, cx?: number, cy?: number) {
		const z = clampZoom(next);
		if (!frame || !svg || z === zoom) return;
		const r = frame.getBoundingClientRect();
		const ax = cx ?? r.left + r.width / 2;
		const ay = cy ?? r.top + r.height / 2;
		const p = pointToMap({ clientX: ax, clientY: ay });
		instant = true;
		zoom = z;
		await tick();
		if (frame && svg) {
			const s = svg.getBoundingClientRect();
			frame.scrollLeft += s.left + ((p.x - view.x) / view.w) * s.width - ax;
			frame.scrollTop += s.top + ((p.y - view.y) / view.h) * s.height - ay;
		}
		requestAnimationFrame(() => (instant = false));
		measure();
	}
	const step = (f: number) => zoomTo(zoom * f);
	function fitView() {
		if (editing) {
			refit();
			return;
		}
		zoom = 1;
		touched = false;
		tick().then(() => centreMap(view));
	}

	// The wheel zooms round the pointer (Nathan, 2026-12-06: a drag already pans), with or without
	// Ctrl or Cmd, and so does a trackpad pinch (a wheel with ctrlKey). Shift with the wheel and a
	// sideways trackpad swipe are left alone: they scroll.
	$effect(() => {
		const f = frame;
		if (!f || still) return;
		const wheel = (e: WheelEvent) => {
			if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
			e.preventDefault();
			const dy = Math.min(60, Math.max(-60, e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY));
			zoomTo(zoom * Math.exp(-dy * 0.006), e.clientX, e.clientY);
		};
		f.addEventListener('wheel', wheel, { passive: false });
		return () => f.removeEventListener('wheel', wheel);
	});

	/** + and - zoom, 0 fits, when the canvas has focus. */
	function frameKey(e: KeyboardEvent) {
		if (still || e.ctrlKey || e.metaKey || e.altKey) return;
		if (e.key === '+' || e.key === '=') {
			e.preventDefault();
			step(1.25);
		} else if (e.key === '-' || e.key === '_') {
			e.preventDefault();
			step(1 / 1.25);
		} else if (e.key === '0') {
			e.preventDefault();
			fitView();
		}
	}

	// Holding Space turns a drag into a pan, even over a box.
	function windowKey(e: KeyboardEvent) {
		if (e.key !== ' ' || still) return;
		if (e.type === 'keyup') {
			spaceDown = false;
			return;
		}
		const t = e.target as Element | null;
		if (t?.closest('input, textarea, select, [contenteditable]')) return;
		if (!hovering && !frame?.contains(document.activeElement)) return;
		spaceDown = true;
		// Space would scroll the page; on a box it still picks it.
		if (!t?.closest?.('.box')) e.preventDefault();
	}

	// Dragging empty canvas pans (the frame's scroll), Shift+drag draws a selection rectangle,
	// the middle button or Space+drag pans over a box too. Touch keeps its native scroll and
	// pinch in the viewer; in the editor one finger pans and two pinch.
	type Gesture =
		| { kind: 'pan'; id: number; sx: number; sy: number; sl: number; st: number; moved: boolean }
		| { kind: 'marquee'; id: number; x: number; y: number; add: boolean; moved: boolean };
	let gesture: Gesture | null = null;
	const touches = new Map<number, { x: number; y: number }>();
	let pinch: { d: number; z: number } | null = null;
	const gap = (a: { x: number; y: number }, b: { x: number; y: number }) =>
		Math.hypot(a.x - b.x, a.y - b.y);

	function startPan(e: PointerEvent) {
		if (!frame) return;
		frame.setPointerCapture(e.pointerId);
		gesture = {
			kind: 'pan',
			id: e.pointerId,
			sx: e.clientX,
			sy: e.clientY,
			sl: frame.scrollLeft,
			st: frame.scrollTop,
			moved: false
		};
		e.preventDefault();
	}
	function frameDownFirst(e: PointerEvent) {
		if (still || gesture) return;
		if (e.button === 1 || (spaceDown && e.button === 0)) {
			e.stopPropagation();
			startPan(e);
		}
	}
	function frameDown(e: PointerEvent) {
		if (still || !frame || e.button) return;
		const t = e.target as Element;
		if (t.closest('.box, .handle')) return;
		if (t.closest('.grab') && !spaceDown) return;
		if (t === frame && (e.offsetX > frame.clientWidth || e.offsetY > frame.clientHeight)) return;
		// A press on empty canvas gives the frame keyboard focus, so + - 0 zoom straight after a click
		// (the pan's preventDefault would otherwise stop the browser focusing it).
		if (e.pointerType !== 'touch') frame.focus({ preventScroll: true });
		if (e.pointerType === 'touch') {
			if (!editing) return;
			frame.setPointerCapture(e.pointerId);
			touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
			if (touches.size === 2) {
				const [a, b] = [...touches.values()];
				gesture = null;
				pinch = { d: gap(a, b), z: zoom };
				return;
			}
		}
		if (gesture) return;
		if (editing && e.shiftKey && e.pointerType !== 'touch') {
			frame.setPointerCapture(e.pointerId);
			const p = pointToMap(e);
			gesture = {
				kind: 'marquee',
				id: e.pointerId,
				x: p.x,
				y: p.y,
				add: e.ctrlKey || e.metaKey,
				moved: false
			};
		} else startPan(e);
	}
	function frameMove(e: PointerEvent) {
		if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
		if (pinch && touches.size >= 2) {
			const [a, b] = [...touches.values()];
			zoomTo(pinch.z * (gap(a, b) / pinch.d), (a.x + b.x) / 2, (a.y + b.y) / 2);
			return;
		}
		const g = gesture;
		if (!g || !frame || g.id !== e.pointerId) return;
		if (g.kind === 'pan') {
			const dx = e.clientX - g.sx;
			const dy = e.clientY - g.sy;
			if (!g.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
			if (!g.moved) panning = true;
			g.moved = true;
			frame.scrollLeft = g.sl - dx;
			frame.scrollTop = g.st - dy;
		} else {
			const p = pointToMap(e);
			const r = {
				x: Math.min(g.x, p.x),
				y: Math.min(g.y, p.y),
				w: Math.abs(p.x - g.x),
				h: Math.abs(p.y - g.y)
			};
			if (!g.moved && (r.w + r.h) * scale < 4) return;
			g.moved = true;
			marquee = r;
		}
	}
	function frameUp(e: PointerEvent, cancelled = false) {
		touches.delete(e.pointerId);
		if (touches.size < 2) pinch = null;
		const g = gesture;
		if (!g || g.id !== e.pointerId) return;
		gesture = null;
		panning = false;
		const m = marquee;
		marquee = null;
		if (cancelled) return;
		if (g.kind === 'marquee' && g.moved && m) {
			onselect?.(
				boxes
					.filter((b) => b.x < m.x + m.w && m.x < b.x + b.w && b.y < m.y + m.h && m.y < b.y + b.h)
					.map((b) => b.id),
				g.add
			);
		} else if (!g.moved) onclear?.();
	}

	/** While a box is dragged near the frame's edge the frame scrolls that way. Returns whether it
	 *  moved, so the caller can work the box's position out again. */
	export function edgeScroll(cx: number, cy: number): boolean {
		if (!frame) return false;
		const EDGE = 48;
		const FASTEST = 18;
		const r = frame.getBoundingClientRect();
		const speed = (near: number, far: number) =>
			near < EDGE
				? -Math.ceil(FASTEST * (1 - Math.max(near, 0) / EDGE))
				: far < EDGE
					? Math.ceil(FASTEST * (1 - Math.max(far, 0) / EDGE))
					: 0;
		const l = frame.scrollLeft;
		const t = frame.scrollTop;
		frame.scrollLeft += speed(cx - r.left, r.right - cx);
		frame.scrollTop += speed(cy - r.top, r.bottom - cy);
		return frame.scrollLeft !== l || frame.scrollTop !== t;
	}

	// The minimap shows only when the drawing is bigger than the frame.
	function measure() {
		if (!frame || !svg) return;
		const f = frame.getBoundingClientRect();
		const s = svg.getBoundingClientRect();
		if (!s.width || !s.height) return;
		const l = Math.max(f.left, s.left);
		const t = Math.max(f.top, s.top);
		const r = Math.min(f.right, s.right);
		const b = Math.min(f.bottom, s.bottom);
		vis = {
			x: view.x + ((l - s.left) / s.width) * view.w,
			y: view.y + ((t - s.top) / s.height) * view.h,
			w: (Math.max(r, l) - l) * (view.w / s.width),
			h: (Math.max(b, t) - t) * (view.h / s.height)
		};
	}
	$effect(() => {
		void [scale, viewport, viewportH, view.w, view.h, boxes.length];
		tick().then(measure);
	});
	const bigger = $derived(!still && !!vis && (vis.w < view.w - 1 || vis.h < view.h - 1));
	function centreOn(e: PointerEvent) {
		const el = e.currentTarget as SVGSVGElement;
		const r = el.getBoundingClientRect();
		if (!frame || !svg || !r.width) return;
		const mx = view.x + ((e.clientX - r.left) / r.width) * view.w;
		const my = view.y + ((e.clientY - r.top) / r.height) * view.h;
		const s = svg.getBoundingClientRect();
		const f = frame.getBoundingClientRect();
		frame.scrollLeft += s.left + ((mx - view.x) / view.w) * s.width - (f.left + f.width / 2);
		frame.scrollTop += s.top + ((my - view.y) / view.h) * s.height - (f.top + f.height / 2);
	}

	const ellipsis = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);
	/** A box's name on up to two lines, broken between words (never mid-word unless one word is
	 *  longer than the box). Anything past the second line ends on a whole word and "…"; the
	 *  button over the box always carries the full name. */
	function nameLines(s: string, max: number): string[] {
		const lines: string[] = [];
		let line = '';
		for (const w of s.split(/\s+/).filter(Boolean)) {
			const next = line ? `${line} ${w}` : w;
			if (next.length <= max) line = next;
			else if (!line) line = ellipsis(w, max);
			else if (lines.length === 0) {
				lines.push(line);
				line = w.length > max ? ellipsis(w, max) : w;
			} else return [lines[0], line.length < max ? `${line}…` : ellipsis(line, max)];
		}
		return line ? [...lines, line] : lines;
	}
	const LINE = 20;
	const kindWords = (b: ViewBox) => (b.gear ? GEAR_KIND_WORDS[b.gear.kind] : 'Label');
	const stateWords = (b: ViewBox) =>
		b.gear && b.gear.state !== 'working'
			? b.gear.state === 'out'
				? 'Out of action'
				: 'Watch it'
			: null;
	const faultWords = (b: ViewBox) =>
		b.faults ? `${b.faults} open ${b.faults === 1 ? 'fault' : 'faults'}` : null;
	const lampWords = (b: ViewBox) => stateWords(b) ?? faultWords(b);
	const summary = (b: PortedBox<ViewBox>) =>
		[
			b.gone ? 'Retired item' : kindWords(b),
			STATUS_WORD[b.status],
			stateWords(b),
			faultWords(b),
			b.sockets.length ? `ports: ${portSummary(b.sockets.map((x) => x.port))}` : null
		]
			.filter(Boolean)
			.join(', ');
	const tint = (b: ViewBox) => (b.gear?.job ? `var(--${b.gear.job})` : 'var(--ink2)');
	const photoOf = (b: ViewBox) => (b.gear?.photo ? photos[b.gear.photo] : undefined);
	const textLeft = (b: ViewBox) => (photoOf(b) ? 62 : b.gear ? 50 : b.w / 2);
	const maxChars = (b: ViewBox) => Math.max(6, Math.floor((b.w - (photoOf(b) ? 74 : 62)) / 9));
	const uid = $props.id();

	/** Plug labels need room: on a short cable they are left to the sheet and the text version. */
	const roomForPorts = (points: { x: number; y: number }[]) =>
		points.reduce(
			(n, p, i) => (i ? n + Math.abs(p.x - points[i - 1].x) + Math.abs(p.y - points[i - 1].y) : 0),
			0
		) >= 200;

	/** A plug label sits just off the box, on the first or last stretch of the line. */
	function portAt(points: { x: number; y: number }[], end: 'from' | 'to') {
		const a = end === 'from' ? points[0] : points[points.length - 1];
		const b = end === 'from' ? points[1] : points[points.length - 2];
		const dx = Math.sign(b.x - a.x);
		const dy = Math.sign(b.y - a.y);
		return dx
			? { x: a.x + dx * 8, y: a.y + 16, anchor: dx > 0 ? 'start' : 'end' }
			: { x: a.x + 8, y: a.y + dy * 14, anchor: 'start' };
	}
</script>

<svelte:window onkeydown={windowKey} onkeyup={windowKey} onblur={() => (spaceDown = false)} />

<div class="stage" class:fill data-map-canvas>
	<div class="pic">
		<!-- A scrollable region is keyboard reachable (arrow keys pan it; + - 0 zoom and fit). The
		     pointer handlers add drag to pan; every one of them has a button or key twin. -->
		<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
		<div
			bind:this={frame}
			class="frame"
			class:editing
			class:space={spaceDown}
			class:panning
			data-tour="map-picture"
			bind:clientWidth={viewport}
			bind:clientHeight={viewportH}
			tabindex="0"
			role="region"
			aria-label="Map picture"
			onpointerdowncapture={frameDownFirst}
			onmousedowncapture={(e) => e.button === 1 && e.preventDefault()}
			onpointerdown={frameDown}
			onpointermove={frameMove}
			onpointerup={(e) => frameUp(e)}
			onpointercancel={(e) => frameUp(e, true)}
			onpointerenter={() => (hovering = true)}
			onpointerleave={() => (hovering = false)}
			onscroll={scrolled}
			onkeydown={frameKey}
		>
			<div class="mid" class:still style:--pan-x="{padX}px" style:--pan-y="{padY}px">
				<svg
					bind:this={svg}
					class:instant
					style:width="{view.w * scale}px"
					style:height="{view.h * scale}px"
					viewBox="{view.x} {view.y} {view.w} {view.h}"
					role="group"
					aria-label="The map. The text version lists every box and what it connects to."
				>
					<defs>
						<marker
							id="arrow-{uid}"
							viewBox="0 0 10 10"
							refX="9"
							refY="5"
							markerWidth="9"
							markerHeight="9"
							orient="auto-start-reverse"
						>
							<path d="M0 0L10 5L0 10z" class="arrow" />
						</marker>
						<pattern
							id="grid-{uid}"
							width={GRID * 2}
							height={GRID * 2}
							patternUnits="userSpaceOnUse"
						>
							<path d="M{GRID * 2} 0H0V{GRID * 2}" class="grid" fill="none" />
						</pattern>
						<!-- Retiring: diagonal strokes across the face, plus the word. -->
						<pattern
							id="strike-{uid}"
							width="10"
							height="10"
							patternUnits="userSpaceOnUse"
							patternTransform="rotate(45)"
						>
							<path d="M0 0V10" class="strike" />
						</pattern>
					</defs>
					<rect width={map.width} height={map.height} fill="url(#grid-{uid})" />

					{#each map.lines as l (l.id)}
						{@const a = byId.get(l.from)}
						{@const b = byId.get(l.to)}
						{@const p = routes.get(l.id)}
						{#if a && b && p}
							{@const hot = lit?.lines.has(l.id)}
							<g
								class="line {l.status} k-{l.kind}"
								class:dim={lit && !hot}
								class:on={pickedLine === l.id}
								class:hit={!!onlinepick}
							>
								<title>
									{cableWords(l, boxName(a), boxName(b))}. {lineWords(
										l.kind,
										l.label,
										l.channels ?? 1
									)}
								</title>
								{#if l.status === 'planned'}
									<!-- A hollow cable: an outline with the gap left open. -->
									<path d={p.d} fill="none" class="hollow" stroke-width={p.width + 3.5} />
								{/if}
								<path
									d={p.d}
									fill="none"
									class="run"
									stroke-width={pickedLine === l.id ? p.width + 1.5 : p.width}
									stroke-dasharray={LINE_KIND_INFO[l.kind].dash}
									marker-end="url(#arrow-{uid})"
								/>
								{#if l.status === 'planned'}
									<path d={p.d} fill="none" class="gap" stroke-width="2" />
								{/if}
								{#if hot}
									<path
										d={p.d}
										fill="none"
										class="flow"
										pathLength="100"
										stroke-width={p.width + 1.5}
									/>
								{/if}
								{#if onlinepick}
									<!-- A wide invisible stroke to click; the same lines are rows in the list. -->
									<path
										d={p.d}
										class="grab"
										fill="none"
										stroke-width="16"
										role="presentation"
										onclick={() => onlinepick(l.id)}
									/>
								{/if}
								{#if l.fromPort && !p.jump && roomForPorts(p.points) && !socketFor(a.sockets, l.fromPort, 'from')}
									{@const q = portAt(p.points, 'from')}
									<text x={q.x} y={q.y} text-anchor={q.anchor} class="port">
										{ellipsis(l.fromPort, 14)}
									</text>
								{/if}
								{#if l.toPort && !p.jump && roomForPorts(p.points) && !socketFor(b.sockets, l.toPort, 'to')}
									{@const q = portAt(p.points, 'to')}
									<text x={q.x} y={q.y} text-anchor={q.anchor} class="port">
										{ellipsis(l.toPort, 14)}
									</text>
								{/if}
								{#if p.label}
									<text
										x={p.label.x}
										y={p.label.y}
										text-anchor={p.label.anchor}
										class="line-label"
										class:gone={l.status === 'retiring'}
									>
										{p.label.text}
									</text>
								{/if}
								{#if p.jump}
									{#each [p.jump.from, p.jump.to] as t, i (i)}
										<text x={t.x} y={t.y} text-anchor={t.anchor} class="line-label jump-tag">
											{t.text}
										</text>
									{/each}
								{/if}
							</g>
						{/if}
					{/each}

					{#if linking}
						{@const from = byId.get(linking.from)}
						{#if from}
							<path
								class="linking"
								d="M{from.x + from.w} {from.y + from.h / 2} L{linking.x} {linking.y}"
								fill="none"
								stroke-width="2.5"
								stroke-dasharray="6 5"
							/>
						{/if}
					{/if}

					{#each boxes as b (b.id)}
						{@const photo = photoOf(b)}
						{@const names = nameLines(boxName(b), maxChars(b))}
						{@const lift = ((names.length - 1) * LINE) / 2}
						{@const under = !!(lampWords(b) || STATUS_WORD[b.status])}
						<g
							class="box {b.status}"
							class:picked={picked === b.id || chosen.has(b.id)}
							class:lifting={lifted.has(b.id)}
							class:plain={!b.gear}
							class:dim={lit && !lit.boxes.has(b.id)}
							class:start={lit && picked === b.id}
							class:editing
							transform="translate({b.x} {b.y})"
						>
							<!-- The drawing is for the eye; the button over it (below) carries the name in full. -->
							<g aria-hidden="true" class="art">
								<rect
									class="face"
									width={b.w}
									height={b.h}
									rx="8"
									stroke-dasharray={b.gone ? '5 4' : b.status === 'planned' ? '9 5' : ''}
								/>
								{#if b.status === 'retiring'}
									<rect class="struck" width={b.w} height={b.h} rx="8" fill="url(#strike-{uid})" />
								{/if}
								{#if b.gear}
									<rect class="tint" width="6" height={b.h} rx="3" style:fill={tint(b)} />
									{#if photo}
										<clipPath id="clip-{uid}-{b.id}">
											<rect x="16" y={(b.head - 36) / 2} width="36" height="36" rx="6" />
										</clipPath>
										<image
											href={photo.src}
											x="16"
											y={(b.head - 36) / 2}
											width="36"
											height="36"
											preserveAspectRatio="xMidYMid slice"
											clip-path="url(#clip-{uid}-{b.id})"
										/>
									{:else}
										<g
											class="icon"
											transform="translate(16 {(b.head - 24) / 2})"
											style:color={tint(b)}
										>
											<path d={GEAR_ICON_PATHS[b.gear.kind]} />
										</g>
									{/if}
								{/if}
								<text
									class="name"
									text-anchor={b.gear ? 'start' : 'middle'}
									dominant-baseline="central"
								>
									{#each names as n, i (i)}
										<tspan
											x={textLeft(b)}
											y={(under ? b.head / 2 - 8 : b.head / 2) - lift + i * LINE}
										>
											{n}
										</tspan>
									{/each}
								</text>
								{#if STATUS_WORD[b.status]}
									<text
										class="status"
										x={textLeft(b)}
										y={b.head / 2 + 10 + lift}
										dominant-baseline="central"
									>
										{STATUS_WORD[b.status]}
									</text>
								{:else if b.gear && lampWords(b)}
									<g
										class="lamp {b.gear.state}"
										transform="translate({textLeft(b)} {b.head / 2 + 3 + lift})"
									>
										{#if b.gear.state === 'watch'}
											<path d="M7 1L13 12H1zM7 5.200v3M7 10v.1" />
										{:else if b.gear.state === 'out'}
											<path d="M2 2l10 10M12 2L2 12" />
										{:else}
											<!-- An open fault on a working item: a ring, not a warning triangle. -->
											<circle cx="7" cy="7" r="5" />
										{/if}
										<text x="20" y="7" dominant-baseline="central">{lampWords(b)}</text>
									</g>
								{/if}
								{#each b.sockets as k (k.port.id)}
									<g class="socket">
										<title>
											{k.port.name}, {k.port.dir === 'both' ? 'in and out' : k.port.dir}, {LINE_KIND_INFO[
												k.port.kind
											].word}
										</title>
										<path
											class="tick"
											d={k.side === 'l' ? `M-4 ${k.y}H6` : `M${b.w - 6} ${k.y}H${b.w + 4}`}
											style:stroke="var(--sig-{k.port.kind})"
										/>
										<text
											class="sock"
											x={k.side === 'l' ? 12 : b.w - 12}
											y={k.y}
											text-anchor={k.side === 'l' ? 'start' : 'end'}
											dominant-baseline="central"
										>
											{ellipsis(k.port.name, Math.max(4, Math.floor((b.w / 2 - 18) / 7.4)))}
										</text>
									</g>
								{/each}
							</g>
							<!-- The button: a clear rect over the whole box, so its name is the full one (the drawn
				     name may be cut short) and the press target is the box itself. -->
							<rect
								class="hitbox"
								width={b.w}
								height={b.h}
								rx="8"
								role="button"
								tabindex="0"
								aria-label="{boxName(b)}. {summary(b)}. {editing
									? 'Pick it. Arrow keys move it one step.'
									: 'Open details.'}"
								aria-pressed={picked === b.id || chosen.has(b.id)}
								onclick={(e) => onpick?.(b.id, e)}
								onpointerdown={(e) => onboxdown?.(e, b)}
								onpointermove={(e) => onboxmove?.(e, b)}
								onpointerup={(e) => onboxup?.(e, b)}
								onpointercancel={(e) => onboxcancel?.(e, b)}
								onkeydown={(e) => {
									if (e.key === 'Enter' || e.key === ' ') {
										e.preventDefault();
										onpick?.(b.id, e);
									} else onboxkey?.(e, b);
								}}
							/>
							{#if editing && picked === b.id}
								<!-- Drag from here to another box to draw a line (or use "Connect to..."). -->
								<circle
									class="handle"
									cx={b.w}
									cy={b.head / 2}
									r="9"
									role="presentation"
									onpointerdown={(e) => {
										e.stopPropagation();
										onhandledown?.(e, b);
									}}
									onpointermove={(e) => onhandlemove?.(e)}
									onpointerup={(e) => onhandleup?.(e)}
									onpointercancel={(e) => onhandleup?.(e)}
								/>
							{/if}
						</g>
					{/each}

					{#if editing && pickedLine}
						{@const pl = map.lines.find((l) => l.id === pickedLine)}
						{@const pa = pl ? byId.get(pl.from) : undefined}
						{@const pb = pl ? byId.get(pl.to) : undefined}
						{#if pl && pa && pb}
							{@const pp = routes.get(pl.id)}
							<!-- Drag either end onto another box to reconnect it (or use the line's own controls). -->
							{#each ['from', 'to'] as const as end (end)}
								{@const at = pp ? (end === 'from' ? pp.ends.from : pp.ends.to) : { x: 0, y: 0 }}
								<circle
									class="handle end"
									cx={at.x}
									cy={at.y}
									r="9"
									role="presentation"
									onpointerdown={(e) => {
										e.stopPropagation();
										onenddown?.(e, pl, end);
									}}
									onpointermove={(e) => onhandlemove?.(e)}
									onpointerup={(e) => onhandleup?.(e)}
									onpointercancel={(e) => onhandleup?.(e)}
								/>
							{/each}
						{/if}
					{/if}

					{#if marquee}
						<rect
							class="marquee"
							x={marquee.x}
							y={marquee.y}
							width={marquee.w}
							height={marquee.h}
							rx="4"
						/>
					{/if}
				</svg>
			</div>
		</div>
		<!-- Fit and zoom sit over the bottom left corner of the picture; the line key bottom right. -->
		{#if !still}
			<div class="zoom" role="group" aria-label="Zoom">
				<IconButton
					icon="minus-circle"
					label="Zoom out"
					onclick={() => step(1 / 1.25)}
					disabled={zoom <= 0.5}
				/>
				<IconButton icon="plus" label="Zoom in" onclick={() => step(1.25)} disabled={zoom >= 4} />
				<IconButton
					icon="fit"
					label={editing ? 'Fit the boxes' : 'Fit the whole map'}
					onclick={fitView}
					disabled={zoom === 1 && !touched && !editing}
				/>
			</div>
		{/if}
		{#if editing && !boxes.length}
			<p class="empty-hint">Pick a gear item on the right to add your first box.</p>
		{/if}
		{#if bigger && vis && boxes.length}
			<!-- Where you are on a big map. Click or drag to move the view; scrolling the picture and
			     the zoom buttons do the same. -->
			<div class="mini" class:viewer={!editing} role="group" aria-label="Map overview">
				<svg
					viewBox="{view.x} {view.y} {view.w} {view.h}"
					role="presentation"
					onpointerdown={(e) => {
						e.currentTarget.setPointerCapture(e.pointerId);
						miniDrag = true;
						centreOn(e);
					}}
					onpointermove={(e) => miniDrag && centreOn(e)}
					onpointerup={() => (miniDrag = false)}
					onpointercancel={() => (miniDrag = false)}
				>
					<rect class="mini-bg" x={view.x} y={view.y} width={view.w} height={view.h} />
					{#each boxes as b (b.id)}
						<rect
							class="mini-box"
							class:on={picked === b.id || chosen.has(b.id)}
							x={b.x}
							y={b.y}
							width={b.w}
							height={b.h}
						/>
					{/each}
					<rect class="mini-view" x={vis.x} y={vis.y} width={vis.w} height={vis.h} />
				</svg>
			</div>
		{/if}
	</div>
	{#if used.length}
		<ul class="key" aria-label="Line key">
			{#each used as k (k)}
				<li>
					<svg
						width="36"
						height="10"
						viewBox="0 0 36 10"
						aria-hidden="true"
						style:color="var(--sig-{k})"
					>
						<line
							x1="1"
							y1="5"
							x2="35"
							y2="5"
							stroke="currentColor"
							stroke-width="2"
							stroke-dasharray={LINE_KIND_INFO[k].dash}
						/>
					</svg>
					{LINE_KIND_INFO[k].word}
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	@media print {
		.zoom {
			display: none;
		}
		.frame {
			overflow: visible;
		}
	}
	.stage {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		min-width: 0;
	}
	.stage.fill {
		height: 100%;
		min-height: 0;
	}
	.pic {
		position: relative;
		min-width: 0;
	}
	/* Over an empty canvas: plain words, never focusable, gone once a box exists. */
	.empty-hint {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		margin: 0;
		padding: var(--s-4);
		text-align: center;
		color: var(--ink2);
		font-size: var(--t-sm);
		pointer-events: none;
	}
	.fill .pic {
		flex: 1 1 auto;
		min-height: 0;
	}
	.fill .frame {
		height: 100%;
		max-height: none;
	}
	/* The picture sits in the middle of a frame larger than it, and scrolls when it is larger. */
	.mid {
		display: grid;
		place-items: center;
		min-width: 100%;
		min-height: 100%;
		width: max-content;
	}
	/* Room to move round the drawing (--pan-x, --pan-y from the script), and clear of the zoom
	   controls along the bottom. */
	.mid {
		/* The room is added to the frame's size (svgOrigin relies on it), not taken out of it. */
		box-sizing: content-box;
		padding: var(--pan-y) var(--pan-x) calc(var(--pan-y) + var(--icon-btn) + var(--s-6));
	}
	.mid.still {
		padding-bottom: 0;
	}
	@media print {
		.mid {
			padding: 0;
		}
	}
	.zoom {
		position: absolute;
		left: var(--s-3);
		bottom: var(--s-3);
		display: flex;
		gap: var(--s-h);
		padding: var(--s-h);
		border-radius: var(--r-md);
		background: var(--sf);
		box-shadow: var(--e-2);
	}
	.key {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-4);
		margin: 0;
		padding: 0;
		list-style: none;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.fill .key {
		position: absolute;
		right: var(--s-3);
		bottom: var(--s-3);
		max-width: calc(100% - 11rem);
		justify-content: flex-end;
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-md);
		background: var(--sf);
		box-shadow: var(--e-2);
	}
	.key li {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
	}
	.frame {
		overflow: auto;
		max-height: min(70dvh, 46rem);
		border: 1px solid var(--ln);
		border-radius: var(--r-md);
		background: var(--sf2);
	}
	/* Empty canvas drags to pan; Space or the middle button does it over a box too. In the editor
	   a finger on empty canvas pans, so the browser keeps its hands off. */
	.frame {
		cursor: grab;
	}
	.frame.editing {
		touch-action: none;
	}
	.frame.panning,
	.frame.panning .box {
		cursor: grabbing;
	}
	.frame.space .box,
	.frame.space .box.editing {
		cursor: grab;
	}
	svg {
		display: block;
		transition:
			width var(--dur-3) var(--ease-out),
			height var(--dur-3) var(--ease-out);
	}
	svg.instant {
		transition: none;
	}
	.marquee {
		fill: var(--ink);
		fill-opacity: 0.08;
		stroke: var(--ink);
		stroke-width: 1.5;
		stroke-dasharray: 6 4;
		pointer-events: none;
	}
	/* The minimap: a small plan of the boxes with an outline round what the frame shows. */
	.mini {
		--mini: 11rem;
		position: absolute;
		top: var(--s-3);
		right: var(--s-5);
		padding: var(--s-2);
		border-radius: var(--r-md);
		background: var(--sf);
		box-shadow: var(--e-2);
	}
	.mini svg {
		width: var(--mini);
		max-height: var(--mini);
		cursor: pointer;
		touch-action: none;
	}
	.mini-bg {
		fill: var(--sf2);
	}
	.mini-box {
		fill: var(--ink2);
		opacity: 0.55;
	}
	.mini-box.on {
		fill: var(--ink);
		opacity: 1;
	}
	.mini-view {
		fill: var(--ink);
		fill-opacity: 0.06;
		stroke: var(--ink);
		stroke-width: 2;
		vector-effect: non-scaling-stroke;
	}
	@media (max-width: 639.98px) {
		.mini.viewer {
			display: none;
		}
	}
	@media print {
		.mini {
			display: none;
		}
	}
	/* A box lifts while it is dragged: a little larger, an ink edge. */
	.art {
		transform-box: fill-box;
		transform-origin: center;
		transition: transform var(--dur-2) var(--ease-out);
	}
	.box.lifting .art {
		transform: scale(1.04);
	}
	.box.lifting .face {
		stroke: var(--ink);
		stroke-width: 3;
	}
	.grid {
		stroke: var(--ln);
		stroke-width: 1;
		opacity: 0.5;
	}
	.run,
	.linking {
		stroke: var(--ink2);
	}
	/* A second cue beside the dash and the word, never alone (DESIGN.md "Colour"). */
	.k-audio .run {
		stroke: var(--sig-audio);
	}
	.k-video .run {
		stroke: var(--sig-video);
	}
	.k-network .run {
		stroke: var(--sig-network);
	}
	.k-power .run {
		stroke: var(--sig-power);
	}
	.k-other .run {
		stroke: var(--sig-other);
	}
	.line.on .run {
		stroke: var(--ink);
	}
	.hollow {
		stroke: var(--ink2);
		stroke-linejoin: round;
		stroke-linecap: round;
	}
	.gap {
		stroke: var(--sf2);
	}
	.line.planned .run {
		stroke: var(--ink2);
		stroke-dasharray: none;
	}
	.line.retiring .run {
		opacity: 0.6;
	}
	.flow {
		stroke: var(--ink);
		stroke-linecap: round;
		stroke-dasharray: 100;
		animation: draw var(--dur-3) var(--ease-out) both;
		pointer-events: none;
	}
	@keyframes draw {
		from {
			stroke-dashoffset: 100;
		}
		to {
			stroke-dashoffset: 0;
		}
	}
	.line .grab {
		stroke: transparent;
		cursor: pointer;
		pointer-events: stroke;
	}
	.arrow {
		fill: var(--ink2);
	}
	.line,
	.box {
		transition:
			opacity var(--dur-2) var(--ease-out),
			transform var(--dur-2) var(--ease-out);
	}
	.dim {
		opacity: 0.25;
	}
	.line-label,
	.port {
		fill: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		paint-order: stroke;
		stroke: var(--sf2);
		stroke-width: 5;
		stroke-linejoin: round;
		user-select: none;
	}
	.port {
		font-size: var(--t-xs);
		font-family: var(--mono, inherit);
	}
	.line-label.gone {
		text-decoration: line-through;
	}
	.box {
		cursor: pointer;
	}
	.hitbox {
		fill: transparent;
		outline: none;
	}
	.box.editing {
		cursor: grab;
	}
	.box.editing .hitbox {
		touch-action: none;
	}
	.face {
		fill: var(--sf);
		stroke: var(--ln);
		stroke-width: 2;
		transition: stroke var(--dur-2) var(--ease-out);
	}
	.plain .face {
		fill: var(--sf2);
	}
	.box.planned .face {
		stroke: var(--ink2);
	}
	.struck {
		pointer-events: none;
	}
	.strike {
		stroke: var(--ink2);
		stroke-width: 1.5;
		opacity: 0.35;
	}
	.box:hover .face {
		stroke: var(--ink2);
	}
	.box:has(.hitbox:focus-visible) .face {
		stroke: var(--acc);
		stroke-width: 4;
	}
	.box.picked .face {
		stroke: var(--ink);
		stroke-width: 3;
	}
	.handle {
		fill: var(--ink);
		stroke: var(--sf);
		stroke-width: 2;
		cursor: crosshair;
		touch-action: none;
	}
	.icon path,
	.lamp path,
	.lamp circle {
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.name {
		fill: var(--ink);
		font-size: var(--t-md);
		font-weight: var(--w-semi);
		user-select: none;
	}
	.sock {
		fill: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		user-select: none;
	}
	.tick {
		fill: none;
		stroke: var(--ink2);
		stroke-width: 2;
		stroke-linecap: round;
	}
	.status {
		fill: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		letter-spacing: var(--tr-label, 0.04em);
		text-transform: uppercase;
		user-select: none;
	}
	.lamp {
		color: var(--warn);
	}
	.lamp.out,
	.lamp.working {
		color: var(--ink);
	}
	.lamp text {
		fill: currentColor;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		user-select: none;
	}
	@media (prefers-reduced-motion: reduce) {
		.line,
		.box,
		.face,
		.art,
		svg {
			transition: none;
		}
		.box.lifting .art {
			transform: none;
		}
		.flow {
			animation: none;
			stroke-dashoffset: 0;
		}
	}
</style>
