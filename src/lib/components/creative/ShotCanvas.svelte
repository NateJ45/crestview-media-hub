<script lang="ts">
	// The picture of a shots map (docs/REFERENCE.md "Shot spots"), shared by the viewer and the editor. Plain
	// SVG over the booth map model, its own drawing so the booth map's canvas stays the signal
	// path's. A spot is a pin card in its job's colour with the job's icon and word; a keep-clear
	// area is a hatched block that says "Keep clear" and why (never colour alone). Every box is a
	// button; in the editor it also drags and moves with the arrow keys, and the page owns what
	// that does. A lit set (a shoot's spots, or "Spots for...") dims the rest.
	// The room is drawn as large as its frame allows (width and height), and the zoom buttons sit
	// on the picture's corner. A box's words are HTML inside the SVG, so a long name wraps to two
	// lines and the whole name stays in the page for a screen reader and voice control.
	import { IconButton } from '#lib/components/ui/index.js';
	import { SPOT_JOB_WORDS, defaultSpot, type SpotDetails, type SpotJob } from '#lib/shot-spots.js';
	import type { SamplePhoto } from '#lib/server/shot-spots.js';

	type Box = { id: string; label: string; x: number; y: number; w: number; h: number };

	let {
		map,
		spots,
		photos = {},
		picked = null,
		lit = null,
		editing = false,
		label,
		onpick,
		onboxdown,
		onboxmove,
		onboxup,
		onboxkey
	}: {
		map: { width: number; height: number; boxes: Box[] };
		spots: Record<string, SpotDetails>;
		/** Public-ready sample pictures by library id; the first of a spot's shows on its pin. */
		photos?: Record<string, SamplePhoto>;
		picked?: string | null;
		lit?: Set<string> | null;
		editing?: boolean;
		/** What the picture is, for screen readers ("Shot spots in Main Sanctuary"). */
		label: string;
		onpick?: (id: string) => void;
		onboxdown?: (e: PointerEvent, box: Box) => void;
		onboxmove?: (e: PointerEvent, box: Box) => void;
		onboxup?: (e: PointerEvent, box: Box) => void;
		onboxkey?: (e: KeyboardEvent, box: Box) => void;
	} = $props();

	let svg = $state<SVGSVGElement>();
	let viewport = $state(0);
	let viewportH = $state(0);
	let zoom = $state(1);
	// As large as fits the frame both ways, up to half as big again as drawn.
	const fit = $derived(
		viewport
			? Math.min(1.5, viewport / map.width, viewportH ? viewportH / map.height : Infinity)
			: 1
	);
	const scale = $derived(fit * zoom);
	const step = (f: number) => (zoom = Math.min(4, Math.max(0.5, Math.round(zoom * f * 100) / 100)));

	/** A pointer position in map units (the editor's drag). */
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

	const uid = $props.id();
	const spotOf = (b: Box) => spots[b.id] ?? defaultSpot();
	const tone = (job: SpotJob) =>
		job === 'photo' ? 'var(--photo)' : job === 'video' ? 'var(--video)' : 'var(--acc)';
	const toneBg = (job: SpotJob) =>
		job === 'photo' ? 'var(--photobg)' : job === 'video' ? 'var(--videobg)' : 'var(--sf2)';
	// 24x24 stroke icons: a stills camera, a video camera, both (a viewfinder), and "keep clear".
	const ICON: Record<SpotJob | 'keep', string> = {
		photo: 'M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
		video: 'M3 7h11a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H3zM15 10.5l6-3v9l-6-3',
		both: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
		keep: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM5.6 5.6l12.8 12.8'
	};
	const thumb = (b: Box) => {
		const s = spotOf(b);
		return s.type === 'spot' ? s.samples.map((x) => photos[x]).find(Boolean) : undefined;
	};
	const named = (b: Box) => {
		const s = spotOf(b);
		return s.type === 'keep-clear'
			? `Keep clear ${b.label}. ${s.note}`
			: `${b.label}, ${SPOT_JOB_WORDS[s.job]}${s.samples.length ? ', with sample pictures' : ''}`;
	};
	const dim = (id: string) => !!lit && !lit.has(id) && picked !== id;
</script>

<div class="shot-canvas">
	<div class="zoom" role="group" aria-label="Zoom">
		<IconButton
			icon="minus"
			label="Zoom out"
			onclick={() => step(1 / 1.25)}
			disabled={zoom <= 0.5}
		/>
		<IconButton icon="plus" label="Zoom in" onclick={() => step(1.25)} disabled={zoom >= 4} />
		<IconButton
			icon="fit"
			label="Fit the room in view"
			onclick={() => (zoom = 1)}
			disabled={zoom === 1}
		/>
	</div>
	<div
		class="frame"
		bind:clientWidth={viewport}
		bind:clientHeight={viewportH}
		style:aspect-ratio="{map.width} / {map.height}"
	>
		<svg
			bind:this={svg}
			viewBox="0 0 {map.width} {map.height}"
			width={viewport ? map.width * scale : undefined}
			height={viewport ? map.height * scale : undefined}
			class:fluid={!viewport}
			role="group"
			aria-label={label}
			class:editing
		>
			<defs>
				<pattern id="{uid}-dots" width="40" height="40" patternUnits="userSpaceOnUse">
					<circle cx="20" cy="20" r="1.6" class="dot" />
				</pattern>
				<pattern
					id="{uid}-hatch"
					width="14"
					height="14"
					patternUnits="userSpaceOnUse"
					patternTransform="rotate(45)"
				>
					<line x1="0" y1="0" x2="0" y2="14" class="hatch" />
				</pattern>
				<clipPath id="{uid}-thumb"><rect width="72" height="72" rx="12" /></clipPath>
			</defs>
			<rect class="floor" x="0" y="0" width={map.width} height={map.height} rx="24" />
			<rect x="0" y="0" width={map.width} height={map.height} rx="24" fill="url(#{uid}-dots)" />

			{#each map.boxes as b (b.id)}
				{@const s = spotOf(b)}
				{@const keep = s.type === 'keep-clear'}
				{@const t = thumb(b)}
				<g
					class="box"
					class:keep
					class:picked={picked === b.id}
					class:dim={dim(b.id) && !keep}
					transform="translate({b.x} {b.y})"
					style:--tone={keep ? 'var(--ink2)' : tone(s.job)}
					style:--tone-bg={keep ? 'var(--sf)' : toneBg(s.job)}
					role="button"
					tabindex="0"
					aria-label={named(b)}
					aria-pressed={picked === b.id}
					data-box={b.id}
					onclick={() => onpick?.(b.id)}
					onkeydown={(e) => {
						if (e.key === 'Enter' || e.key === ' ') {
							e.preventDefault();
							onpick?.(b.id);
						} else onboxkey?.(e, b);
					}}
					onpointerdown={(e) => onboxdown?.(e, b)}
					onpointermove={(e) => onboxmove?.(e, b)}
					onpointerup={(e) => onboxup?.(e, b)}
				>
					{#if keep}
						<rect class="keep-fill" width={b.w} height={b.h} rx="14" fill="url(#{uid}-hatch)" />
						<rect class="keep-edge" width={b.w} height={b.h} rx="14" />
						<g transform="translate(16 16)">
							<rect class="keep-tag" width={Math.min(b.w - 32, 176)} height="40" rx="20" />
							<path d={ICON.keep} transform="translate(10 7) scale(1.1)" class="ico" />
							<text x="46" y="27" class="keep-word">{'Keep clear '}</text>
						</g>
						<foreignObject
							x="18"
							y="60"
							width={Math.max(0, b.w - 36)}
							height={Math.max(0, b.h - 72)}
						>
							<div class="words end"><span class="name">{b.label}</span></div>
						</foreignObject>
					{:else}
						<rect class="card" width={b.w} height={b.h} rx="16" />
						{#if t}
							<g transform="translate(14 {(b.h - 72) / 2})">
								<image
									href={t.src}
									width="72"
									height="72"
									preserveAspectRatio="xMidYMid slice"
									clip-path="url(#{uid}-thumb)"
								/>
								<rect class="thumb-ring" width="72" height="72" rx="12" />
							</g>
						{:else}
							<g transform="translate(14 {(b.h - 60) / 2})">
								<rect class="pin" width="60" height="60" rx="30" />
								<path d={ICON[s.job]} transform="translate(12 12) scale(1.5)" class="ico on-pin" />
							</g>
						{/if}
						<foreignObject
							x={t ? 98 : 86}
							y="6"
							width={Math.max(0, b.w - (t ? 110 : 98))}
							height={Math.max(0, b.h - 12)}
						>
							<div class="words">
								<span class="name">{b.label}</span>
								<span class="job">{SPOT_JOB_WORDS[s.job]}</span>
							</div>
						</foreignObject>
					{/if}
				</g>
			{/each}
		</svg>
	</div>
</div>

<style>
	.shot-canvas {
		position: relative;
		min-width: 0;
	}
	/* A row above the room on a phone (a corner there would hide a spot); from 640px on the
	   picture's corner, as a map's own controls sit. */
	.zoom {
		display: flex;
		justify-content: flex-end;
		gap: var(--s-h);
		margin-bottom: var(--s-1);
	}
	@media (min-width: 640px) {
		.zoom {
			position: absolute;
			right: var(--s-2);
			bottom: var(--s-2);
			z-index: 1;
			margin: 0;
			padding: var(--s-h);
			border-radius: var(--r-pill);
			background: var(--sf);
			box-shadow: var(--elev-raised);
		}
	}
	.frame {
		overflow: auto;
		border-radius: var(--r-lg);
		border: var(--ring-w-1) solid var(--ln);
		background: var(--sf2);
		max-height: 72vh; /* raw-ok: keeps the room in view on a laptop */
		overscroll-behavior: contain;
	}
	svg {
		display: block;
		margin-inline: auto;
		touch-action: pan-x pan-y;
	}
	/* Before the frame is measured (first paint): fill the width, so nothing jumps. */
	svg.fluid {
		width: 100%;
		height: auto;
	}
	svg.editing .box {
		cursor: grab;
	}
	svg.editing {
		touch-action: none;
	}
	.floor {
		fill: var(--sf);
	}
	.dot {
		fill: var(--ln2);
	}
	.hatch {
		stroke: var(--ln2);
		stroke-width: 5;
	}
	.box {
		cursor: pointer;
		outline: none;
		transition: opacity var(--dur-2) var(--ease-out);
	}
	.box.dim {
		opacity: 0.32;
	}
	.card {
		fill: var(--sf);
		stroke: var(--ln2);
		stroke-width: 1.5;
		filter: drop-shadow(0 2px 6px rgb(0 0 0 / 0.08)); /* raw-ok: SVG drop shadow, no token form */
		transition:
			stroke var(--dur-1) var(--ease-out),
			stroke-width var(--dur-1) var(--ease-out);
	}
	.box:hover .card,
	.box:focus-visible .card,
	.box.picked .card {
		stroke: var(--tone);
		stroke-width: 3;
	}
	.box:focus-visible .card,
	.box:focus-visible .keep-edge {
		stroke: var(--acc);
		stroke-width: 4;
	}
	.pin {
		fill: var(--tone-bg);
		stroke: var(--tone);
		stroke-width: 2;
	}
	.thumb-ring {
		fill: none;
		stroke: var(--tone);
		stroke-width: 2;
	}
	.ico {
		fill: none;
		stroke: var(--tone);
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	foreignObject {
		pointer-events: none;
	}
	.words {
		display: flex;
		flex-direction: column;
		justify-content: center;
		height: 100%;
	}
	.words.end {
		justify-content: flex-end;
	}
	.name {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		overflow: hidden;
		color: var(--ink);
		font-size: 17px; /* raw-ok: SVG map units, scaled with the picture */
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
	}
	.job {
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
		color: var(--tone);
		font-size: 16px; /* raw-ok: SVG map units, scaled with the picture */
		font-weight: var(--w-semi);
	}
	.keep-fill {
		opacity: 0.9;
	}
	.keep-edge {
		fill: none;
		stroke: var(--ink3);
		stroke-width: 2;
		stroke-dasharray: 8 6;
	}
	.box.keep.picked .keep-edge,
	.box.keep:hover .keep-edge {
		stroke: var(--ink);
		stroke-width: 3;
	}
	.keep-tag {
		fill: var(--sf);
		stroke: var(--ln2);
	}
	.keep-word {
		fill: var(--ink);
		font-size: 18px; /* raw-ok: SVG map units, scaled with the picture */
		font-weight: var(--w-bold);
		letter-spacing: 0.04em; /* raw-ok: small caps label inside the SVG */
		text-transform: uppercase;
	}
	@media (prefers-reduced-motion: reduce) {
		.box,
		.card {
			transition: none;
		}
	}
</style>
