<script lang="ts">
	// "Rotate in 3D" on a panel trainer (DESIGN.md "Panel trainers"). Mounted only while the view
	// is on, so three.js (its own chunk, `panel3d-scene.ts`) is fetched by that press and never
	// otherwise. The same panel data builds the solids; a tap on one picks that control, and the
	// words show beside it exactly as on the flat drawing. Turning has buttons (left, right, tilt
	// up and down, back to the front) as well as a drag, and the canvas takes the arrow keys
	// (WCAG 2.2, 2.5.7). Under reduced motion the camera jumps instead of turning. If the browser
	// cannot draw it, `onfallback` says so and the flat drawing stays.
	import { onMount } from 'svelte';
	import { Button } from '#lib/components/ui/index.js';
	import type { Panel } from '#lib/panels/index.js';
	import {
		buildParts,
		dragOrbit,
		facingWords,
		startOrbit,
		stepOrbit,
		type Orbit,
		type OrbitStep
	} from '#lib/panels/panel3d.js';
	import type { PanelScene } from './panel3d-scene.js';

	let {
		panel,
		selected = null,
		onpick,
		onfallback
	}: {
		panel: Panel;
		selected?: string | null;
		onpick: (id: string) => void;
		onfallback: (why: string) => void;
	} = $props();

	let canvas = $state<HTMLCanvasElement>();
	let wrap = $state<HTMLElement>();
	let scene = $state<PanelScene | null>(null);
	// svelte-ignore state_referenced_locally
	let orbit = $state<Orbit>(startOrbit(panel, 1.6));
	let loading = $state(true);

	const reduced = () =>
		typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

	function webglWorks(): boolean {
		try {
			const c = document.createElement('canvas');
			const gl = c.getContext('webgl2') ?? c.getContext('webgl');
			gl?.getExtension('WEBGL_lose_context')?.loseContext();
			return !!gl;
		} catch {
			return false;
		}
	}

	onMount(() => {
		let gone = false;
		let made: PanelScene | null = null;
		const cleanups: (() => void)[] = [];
		if (!webglWorks()) {
			onfallback('3D is not available in this browser, so here is the flat drawing.');
			return;
		}
		(async () => {
			try {
				const mod = await import('./panel3d-scene.js');
				if (gone || !canvas) return;
				const aspect = (canvas.clientWidth || 640) / (canvas.clientHeight || 400);
				orbit = startOrbit(panel, aspect);
				made = await mod.createPanelScene({
					canvas,
					parts: buildParts(panel),
					orbit,
					reduced
				});
				if (gone) return made.dispose();
				scene = made;
				loading = false;
				made.highlight(selected);
				// Follow the theme (the shared switch writes data-theme; else the device decides).
				const recolour = () => made?.recolour();
				const watch = new MutationObserver(recolour);
				watch.observe(document.documentElement, {
					attributes: true,
					attributeFilter: ['data-theme']
				});
				const mq = matchMedia('(prefers-color-scheme: dark)');
				mq.addEventListener('change', recolour);
				const ro = new ResizeObserver(() => made?.resize());
				ro.observe(wrap!);
				cleanups.push(
					() => watch.disconnect(),
					() => mq.removeEventListener('change', recolour),
					() => ro.disconnect()
				);
			} catch {
				if (!gone) onfallback('The 3D view did not load, so here is the flat drawing.');
			}
		})();
		return () => {
			gone = true;
			for (const c of cleanups) c();
			made?.dispose();
			scene = null;
		};
	});

	$effect(() => {
		scene?.highlight(selected);
	});

	function go(next: Orbit, instant = false) {
		orbit = next;
		scene?.setOrbit(next, instant);
	}
	const step = (s: OrbitStep) => go(stepOrbit(orbit, s));
	const reset = () => go(startOrbit(panel, scene?.aspect() ?? 1.6));

	// Drag to turn; a press that barely moves is a tap that picks.
	let down: { x: number; y: number; moved: boolean } | null = null;
	function pointerdown(e: PointerEvent) {
		down = { x: e.clientX, y: e.clientY, moved: false };
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
	}
	function pointermove(e: PointerEvent) {
		if (!down) return;
		const dx = e.clientX - down.x;
		const dy = e.clientY - down.y;
		if (!down.moved && Math.hypot(dx, dy) < 5) return;
		down.moved = true;
		down.x = e.clientX;
		down.y = e.clientY;
		go(dragOrbit(orbit, dx, dy), true);
	}
	function pointerup(e: PointerEvent) {
		const d = down;
		down = null;
		if (!d || d.moved || !scene) return;
		const id = scene.pick(e.clientX, e.clientY);
		if (id) onpick(id);
	}
	function keys(e: KeyboardEvent) {
		const map: Record<string, OrbitStep> = {
			ArrowLeft: 'left',
			ArrowRight: 'right',
			ArrowUp: 'up',
			ArrowDown: 'down'
		};
		const s = map[e.key];
		if (s) {
			e.preventDefault();
			step(s);
		} else if (e.key === 'Home') {
			e.preventDefault();
			reset();
		}
	}
</script>

<div class="three" bind:this={wrap}>
	<!-- The canvas is a pointer shortcut and takes the arrow keys; the buttons and the list of
	controls do every job it does (WCAG 2.2, 2.5.7). -->
	<canvas
		bind:this={canvas}
		tabindex="0"
		aria-label="3D view of the {panel.name}. Arrow keys turn it, Home returns to the front. The list of controls does everything the picture does."
		onpointerdown={pointerdown}
		onpointermove={pointermove}
		onpointerup={pointerup}
		onpointercancel={() => (down = null)}
		onkeydown={keys}
	></canvas>
	{#if loading}
		<p class="loading" role="status">Loading the 3D view</p>
	{/if}
</div>
<div class="turn" role="group" aria-label="Turn the 3D view">
	<Button variant="secondary" onclick={() => step('left')}>Turn left</Button>
	<Button variant="secondary" onclick={() => step('right')}>Turn right</Button>
	<Button variant="secondary" onclick={() => step('up')}>Tilt up</Button>
	<Button variant="secondary" onclick={() => step('down')}>Tilt down</Button>
	<Button variant="quiet" icon="resume" onclick={reset}>Back to the front</Button>
	<span class="visually-hidden" role="status">{facingWords(orbit)}</span>
</div>

<style>
	.three {
		position: relative;
		width: 100%;
		aspect-ratio: 16 / 9;
		min-height: 15rem;
		border-radius: var(--r-lg);
		overflow: hidden;
		background: var(--face);
		box-shadow: inset 0 0 0 var(--ring-w-1) var(--side-line);
	}
	canvas {
		display: block;
		width: 100%;
		height: 100%;
		touch-action: none;
		cursor: grab;
	}
	canvas:active {
		cursor: grabbing;
	}
	canvas:focus-visible {
		outline: 3px solid var(--faceink);
		outline-offset: -3px;
	}
	.loading {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		margin: 0;
		color: var(--faceink);
		font-size: var(--t-sm);
		pointer-events: none;
	}
	.turn {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		margin-top: var(--s-2);
	}
</style>
