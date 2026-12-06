<script lang="ts">
	// The picture of a booth map, shared by the viewer and the editor (docs/BOOTH-MAP-PLAN.md):
	// the zoom bar, the line key and the SVG in a scrolling frame. Plain SVG, no library. A box
	// is a button. In the editor (`editing`) a box also drags and moves with the arrow keys, and
	// the picked box shows a handle to drag a line out of; the editor owns what those do.
	// Planned and retiring parts carry a word and a pattern (never colour alone, never amber, which
	// is "Watch it"). A trace lights one path and draws it along; the rest dims.
	import { IconButton } from '#lib/components/ui/index.js';
	import { GEAR_ICON_PATHS } from '#lib/gear-icons.js';
	import {
		boxName,
		cableWords,
		GRID,
		LINE_KIND_INFO,
		LINE_KINDS,
		lineWords,
		linePath,
		STATUS_WORD,
		type MapLine,
		type ViewBox
	} from '#lib/gear-map.js';
	import { GEAR_KIND_WORDS } from '#lib/gear.js';
	import type { GearPhoto } from '#lib/server/gear.js';

	let {
		map,
		picked = null,
		pickedLine = null,
		lit = null,
		photos = {},
		editing = false,
		linking = null,
		fill = false,
		still = false,
		onpick,
		onlinepick,
		onboxdown,
		onboxmove,
		onboxup,
		onboxkey,
		onhandledown
	}: {
		map: { width: number; height: number; boxes: ViewBox[]; lines: MapLine[] };
		picked?: string | null;
		pickedLine?: string | null;
		/** The trace: only these boxes and lines are at full strength, the rest dim. */
		lit?: { boxes: Set<string>; lines: Set<string> } | null;
		/** Library photos by the `media:<id>` a gear item holds. */
		photos?: Record<string, GearPhoto>;
		editing?: boolean;
		/** A line being dragged out of a box, to the point (x, y) in map units. */
		linking?: { from: string; x: number; y: number } | null;
		/** Fill the parent's height (the map screens): the picture then fits both ways and sits in
		 *  the middle. Off (a printed sheet), it fits the width and is as tall as it needs. */
		fill?: boolean;
		/** A picture to read, never to zoom (the plan sheet): no fit and zoom buttons. */
		still?: boolean;
		onpick?: (id: string) => void;
		onlinepick?: (id: string) => void;
		onboxdown?: (e: PointerEvent, box: ViewBox) => void;
		onboxmove?: (e: PointerEvent, box: ViewBox) => void;
		onboxup?: (e: PointerEvent, box: ViewBox) => void;
		onboxkey?: (e: KeyboardEvent, box: ViewBox) => void;
		onhandledown?: (e: PointerEvent, box: ViewBox) => void;
	} = $props();

	let svg = $state<SVGSVGElement>();
	let viewport = $state(0);
	let viewportH = $state(0);
	let zoom = $state(1);

	// The picture starts fitted to its box (a phone sees the whole thing at once): to the width,
	// and when it fills a panel to the height too, clear of the controls along the bottom edge.
	const BAND = 56;
	// What is drawn: the whole map while editing (there has to be room to drag into), otherwise
	// just the part that holds boxes, with a margin, so a small drawing on a large map is not a
	// speck in an empty frame. Reading a map may also scale it up a little to use the panel.
	const view = $derived.by(() => {
		const whole = { x: 0, y: 0, w: map.width, h: map.height };
		if (editing || !map.boxes.length) return whole;
		const pad = GRID * 2;
		const x0 = Math.max(0, Math.min(...map.boxes.map((b) => b.x)) - pad);
		const y0 = Math.max(0, Math.min(...map.boxes.map((b) => b.y)) - pad);
		const x1 = Math.min(map.width, Math.max(...map.boxes.map((b) => b.x + b.w)) + pad);
		const y1 = Math.min(map.height, Math.max(...map.boxes.map((b) => b.y + b.h)) + pad);
		return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : whole;
	});
	const fit = $derived.by(() => {
		if (!viewport) return 1;
		const w = viewport / view.w;
		const h = fill && viewportH > BAND * 3 ? (viewportH - BAND) / view.h : Infinity;
		return Math.min(editing || !fill ? 1 : 1.5, w, h);
	});
	const scale = $derived(fit * zoom);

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

	const byId = $derived(new Map(map.boxes.map((b) => [b.id, b])));
	const used = $derived(LINE_KINDS.filter((k) => map.lines.some((l) => l.kind === k)));
	const step = (f: number) => (zoom = Math.min(4, Math.max(0.5, Math.round(zoom * f * 100) / 100)));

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
	const summary = (b: ViewBox) =>
		[b.gone ? 'Retired item' : kindWords(b), STATUS_WORD[b.status], stateWords(b), faultWords(b)]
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

<div class="stage" class:fill>
	<div class="pic">
		<!-- A scrollable region is keyboard reachable (arrow keys pan it). -->
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div
			class="frame"
			data-tour="map-picture"
			bind:clientWidth={viewport}
			bind:clientHeight={viewportH}
			tabindex="0"
			role="region"
			aria-label="Map picture"
		>
			<div class="mid" class:still>
				<svg
					bind:this={svg}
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
						{#if a && b}
							{@const p = linePath(a, b)}
							{@const hot = lit?.lines.has(l.id)}
							<g
								class="line {l.status}"
								class:dim={lit && !hot}
								class:on={pickedLine === l.id}
								class:hit={!!onlinepick}
							>
								<title>{cableWords(l, boxName(a), boxName(b))}. {lineWords(l.kind, l.label)}</title>
								{#if l.status === 'planned'}
									<!-- A hollow cable: an outline with the gap left open. -->
									<path d={p.d} fill="none" class="hollow" stroke-width="6" />
								{/if}
								<path
									d={p.d}
									fill="none"
									class="run"
									stroke-width={pickedLine === l.id ? 4 : 2.5}
									stroke-dasharray={LINE_KIND_INFO[l.kind].dash}
									marker-end="url(#arrow-{uid})"
								/>
								{#if l.status === 'planned'}
									<path d={p.d} fill="none" class="gap" stroke-width="2" />
								{/if}
								{#if hot}
									<path d={p.d} fill="none" class="flow" pathLength="100" stroke-width="4" />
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
								{#if l.fromPort && roomForPorts(p.points)}
									{@const q = portAt(p.points, 'from')}
									<text x={q.x} y={q.y} text-anchor={q.anchor} class="port">
										{ellipsis(l.fromPort, 14)}
									</text>
								{/if}
								{#if l.toPort && roomForPorts(p.points)}
									{@const q = portAt(p.points, 'to')}
									<text x={q.x} y={q.y} text-anchor={q.anchor} class="port">
										{ellipsis(l.toPort, 14)}
									</text>
								{/if}
								{#if l.label || STATUS_WORD[l.status]}
									<text
										x={p.mid.x}
										y={p.mid.y - 6}
										text-anchor="middle"
										class="line-label"
										class:gone={l.status === 'retiring'}
									>
										{[STATUS_WORD[l.status], l.label].filter(Boolean).join(' · ')}
									</text>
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

					{#each map.boxes as b (b.id)}
						{@const photo = photoOf(b)}
						{@const names = nameLines(boxName(b), maxChars(b))}
						{@const lift = ((names.length - 1) * LINE) / 2}
						{@const under = !!(lampWords(b) || STATUS_WORD[b.status])}
						<g
							class="box {b.status}"
							class:picked={picked === b.id}
							class:plain={!b.gear}
							class:dim={lit && !lit.boxes.has(b.id)}
							class:start={lit && picked === b.id}
							class:editing
							transform="translate({b.x} {b.y})"
						>
							<!-- The drawing is for the eye; the button over it (below) carries the name in full. -->
							<g aria-hidden="true">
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
											<rect x="16" y={(b.h - 36) / 2} width="36" height="36" rx="6" />
										</clipPath>
										<image
											href={photo.src}
											x="16"
											y={(b.h - 36) / 2}
											width="36"
											height="36"
											preserveAspectRatio="xMidYMid slice"
											clip-path="url(#clip-{uid}-{b.id})"
										/>
									{:else}
										<g
											class="icon"
											transform="translate(16 {(b.h - 24) / 2})"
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
										<tspan x={textLeft(b)} y={(under ? b.h / 2 - 8 : b.h / 2) - lift + i * LINE}>
											{n}
										</tspan>
									{/each}
								</text>
								{#if STATUS_WORD[b.status]}
									<text
										class="status"
										x={textLeft(b)}
										y={b.h / 2 + 10 + lift}
										dominant-baseline="central"
									>
										{STATUS_WORD[b.status]}
									</text>
								{:else if b.gear && lampWords(b)}
									<g
										class="lamp {b.gear.state}"
										transform="translate({textLeft(b)} {b.h / 2 + 3 + lift})"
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
								aria-pressed={picked === b.id}
								onclick={() => onpick?.(b.id)}
								onpointerdown={(e) => onboxdown?.(e, b)}
								onpointermove={(e) => onboxmove?.(e, b)}
								onpointerup={(e) => onboxup?.(e, b)}
								onkeydown={(e) => {
									if (e.key === 'Enter' || e.key === ' ') {
										e.preventDefault();
										onpick?.(b.id);
									} else onboxkey?.(e, b);
								}}
							/>
							{#if editing && picked === b.id}
								<!-- Drag from here to another box to draw a line (or use "Connect to..."). -->
								<circle
									class="handle"
									cx={b.w}
									cy={b.h / 2}
									r="9"
									role="presentation"
									onpointerdown={(e) => {
										e.stopPropagation();
										onhandledown?.(e, b);
									}}
								/>
							{/if}
						</g>
					{/each}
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
					label="Fit the whole map"
					onclick={() => (zoom = 1)}
					disabled={zoom === 1}
				/>
			</div>
		{/if}
	</div>
	{#if used.length}
		<ul class="key" aria-label="Line key">
			{#each used as k (k)}
				<li>
					<svg width="36" height="10" viewBox="0 0 36 10" aria-hidden="true">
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
	.mid {
		padding-bottom: calc(var(--icon-btn) + var(--s-6));
	}
	.mid.still {
		padding-bottom: 0;
	}
	@media print {
		.mid {
			padding-bottom: 0;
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
	svg {
		display: block;
		transition:
			width var(--dur-3) var(--ease-out),
			height var(--dur-3) var(--ease-out);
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
		svg {
			transition: none;
		}
		.flow {
			animation: none;
			stroke-dashoffset: 0;
		}
	}
</style>
