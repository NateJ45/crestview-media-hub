<script lang="ts">
	// The picture of a booth map, shared by the viewer and the editor (docs/BOOTH-MAP-PLAN.md):
	// the zoom bar, the line key and the SVG in a scrolling frame. Plain SVG, no library. A box
	// is a button. In the editor (`editing`) a box also drags and moves with the arrow keys, and
	// the picked box shows a handle to drag a line out of; the editor owns what those do.
	import { Button } from '#lib/components/ui/index.js';
	import { GEAR_ICON_PATHS } from '#lib/gear-icons.js';
	import {
		boxName,
		LINE_KIND_INFO,
		LINE_KINDS,
		lineWords,
		linePath,
		type MapLine,
		type ViewBox
	} from '#lib/gear-map.js';
	import { GEAR_KIND_WORDS } from '#lib/gear.js';

	let {
		map,
		picked = null,
		pickedLine = null,
		lit = null,
		editing = false,
		linking = null,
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
		editing?: boolean;
		/** A line being dragged out of a box, to the point (x, y) in map units. */
		linking?: { from: string; x: number; y: number } | null;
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
	let zoom = $state(1);

	// The picture starts fitted to the width of its box (a phone sees the whole thing at once).
	const fit = $derived(viewport ? Math.min(1, viewport / map.width) : 1);
	const scale = $derived(fit * zoom);

	/** A pointer position in map units. */
	export function pointToMap(e: { clientX: number; clientY: number }): { x: number; y: number } {
		const r = svg?.getBoundingClientRect();
		if (!r || !r.width) return { x: 0, y: 0 };
		return {
			x: ((e.clientX - r.left) / r.width) * map.width,
			y: ((e.clientY - r.top) / r.height) * map.height
		};
	}
	/** Screen pixels for one map unit. */
	export const pixelsPerUnit = () => scale;

	const byId = $derived(new Map(map.boxes.map((b) => [b.id, b])));
	const used = $derived(LINE_KINDS.filter((k) => map.lines.some((l) => l.kind === k)));
	const step = (f: number) => (zoom = Math.min(4, Math.max(0.5, Math.round(zoom * f * 100) / 100)));

	const ellipsis = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);
	const kindWords = (b: ViewBox) => (b.gear ? GEAR_KIND_WORDS[b.gear.kind] : 'Label');
	const stateWords = (b: ViewBox) =>
		b.gear && b.gear.state !== 'working'
			? b.gear.state === 'out'
				? 'Out of action'
				: 'Watch it'
			: null;
	const summary = (b: ViewBox) =>
		[b.gone ? 'Retired item' : kindWords(b), stateWords(b)].filter(Boolean).join(', ');
	const tint = (b: ViewBox) => (b.gear?.job ? `var(--${b.gear.job})` : 'var(--ink2)');
	const maxChars = (b: ViewBox) => Math.max(6, Math.floor((b.w - 62) / 9));
	const uid = $props.id();
</script>

<div class="bar">
	<div class="zoom" role="group" aria-label="Zoom">
		<Button variant="secondary" size="sm" onclick={() => step(1 / 1.25)} disabled={zoom <= 0.5}>
			Zoom out
		</Button>
		<Button variant="secondary" size="sm" onclick={() => step(1.25)} disabled={zoom >= 4}>
			Zoom in
		</Button>
		<Button variant="quiet" size="sm" onclick={() => (zoom = 1)} disabled={zoom === 1}>Fit</Button>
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

<!-- A scrollable region is keyboard reachable (arrow keys pan it). -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="frame" bind:clientWidth={viewport} tabindex="0" role="region" aria-label="Map picture">
	<svg
		bind:this={svg}
		width={map.width * scale}
		height={map.height * scale}
		viewBox="0 0 {map.width} {map.height}"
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
		</defs>

		{#each map.lines as l (l.id)}
			{@const a = byId.get(l.from)}
			{@const b = byId.get(l.to)}
			{#if a && b}
				{@const p = linePath(a, b)}
				<g
					class="line"
					class:dim={lit && !lit.lines.has(l.id)}
					class:on={pickedLine === l.id}
					class:hit={!!onlinepick}
				>
					<title>{boxName(a)} to {boxName(b)}: {lineWords(l.kind, l.label)}</title>
					<path
						d={p.d}
						fill="none"
						stroke-width={pickedLine === l.id ? 4 : 2.5}
						stroke-dasharray={LINE_KIND_INFO[l.kind].dash}
						marker-end="url(#arrow-{uid})"
					/>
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
					{#if l.label}
						<text x={p.mid.x} y={p.mid.y - 6} text-anchor="middle" class="line-label">
							{l.label}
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
			<g
				class="box"
				class:picked={picked === b.id}
				class:plain={!b.gear}
				class:dim={lit && !lit.boxes.has(b.id)}
				class:editing
				transform="translate({b.x} {b.y})"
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
			>
				<rect class="face" width={b.w} height={b.h} rx="8" stroke-dasharray={b.gone ? '5 4' : ''} />
				{#if b.gear}
					<rect class="tint" width="6" height={b.h} rx="3" style:fill={tint(b)} />
					<g class="icon" transform="translate(16 {(b.h - 24) / 2})" style:color={tint(b)}>
						<path d={GEAR_ICON_PATHS[b.gear.kind]} />
					</g>
				{/if}
				<text
					class="name"
					x={b.gear ? 50 : b.w / 2}
					y={b.gear && b.gear.state !== 'working' ? b.h / 2 - 4 : b.h / 2}
					text-anchor={b.gear ? 'start' : 'middle'}
					dominant-baseline="central"
				>
					{ellipsis(boxName(b), maxChars(b))}
				</text>
				{#if b.gear && b.gear.state !== 'working'}
					<g class="lamp {b.gear.state}" transform="translate(50 {b.h / 2 + 8})">
						{#if b.gear.state === 'watch'}
							<path d="M7 1L13 12H1zM7 5.200v3M7 10v.1" />
						{:else}
							<path d="M2 2l10 10M12 2L2 12" />
						{/if}
						<text x="20" y="7" dominant-baseline="central">{stateWords(b)}</text>
					</g>
				{/if}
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

<style>
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3) var(--s-5);
	}
	.zoom {
		display: flex;
		gap: var(--s-2);
	}
	.key {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2) var(--s-4);
		margin: 0;
		padding: 0;
		list-style: none;
		color: var(--ink2);
		font-size: var(--t-sm);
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
	}
	.line path,
	.linking {
		stroke: var(--ink2);
	}
	.line.on path {
		stroke: var(--ink);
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
	.line-label {
		fill: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		paint-order: stroke;
		stroke: var(--sf2);
		stroke-width: 5;
		stroke-linejoin: round;
	}
	.box {
		cursor: pointer;
		outline: none;
	}
	.box.editing {
		cursor: grab;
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
	.box:hover .face {
		stroke: var(--ink2);
	}
	.box:focus-visible .face {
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
	.lamp path {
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
	.lamp {
		color: var(--warn);
	}
	.lamp.out {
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
		.face {
			transition: none;
		}
	}
</style>
