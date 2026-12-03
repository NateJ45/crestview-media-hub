<script lang="ts">
	// The sound desk trainer's "Rotate in 3D" view (DESIGN.md "Desk trainer, 3D view"). Loaded by
	// dynamic import from DeskExplore only when someone presses the button. It checks first that
	// this device can draw it (WebGL, no data saver, enough memory, gzip); then fetches the
	// sidecar and the gzipped model through the team-only 3D route, then three.js (its own chunk).
	// Anything wrong hands a plain sentence back and the pictures return: never a blank canvas.
	// Every move has a button (turn, tilt, zoom, reset, the five views); arrow keys turn when the
	// canvas has focus; the control list stays the keyboard and screen-reader path.
	import { onMount } from 'svelte';
	import Icon from '../Icon.svelte';
	import { Segmented } from '#lib/components/ui/index.js';
	import {
		FALLBACK_WORDS,
		desk3dFallback,
		desk3dUrl,
		dragValue,
		parseDesk3d,
		stepValue,
		valueShare,
		valueWords,
		type Desk3dControl,
		type Desk3dFallback,
		type Desk3dSet,
		type OrbitStep
	} from '#lib/desk3d.js';
	import { ringPlace, type Box } from '#lib/desk.js';
	import type { DeskScene } from './desk3d-scene.js';

	let {
		version,
		ids,
		name,
		best,
		views,
		owner,
		onpick,
		onfallback,
		values = $bindable({}),
		onvalue
	}: {
		/** The render set's version (the model lives beside its pictures). */
		version: string;
		/** The current control's ids (one control can be a group, like the channel faders). */
		ids: readonly string[];
		/** The current control's name, for the tag and the text alternative. */
		name: string;
		/** The view that shows the current control best. */
		best: string;
		views: readonly { id: string; label: string }[];
		/** Control id -> trainer key, for taps. */
		owner: ReadonlyMap<string, string>;
		onpick: (key: string) => void;
		onfallback: (sentence: string) => void;
		/** Knob turns (degrees) and fader offsets (metres from rest), by control id. Visual only. */
		values?: Record<string, number>;
		/** Told about every change of a value, for another mode (Try it) to follow. */
		onvalue?: (node: string, value: number) => void;
	} = $props();

	let canvas = $state<HTMLCanvasElement>();
	let wrap = $state<HTMLElement>();
	let scene = $state<DeskScene | null>(null);
	let set = $state<Desk3dSet | null>(null);
	let loading = $state(0);
	let view = $state('operator-seat');
	let ring = $state<Box | null>(null);
	let facing = $state('');
	// Set by a tap on the desk: the next change of control keeps the camera where it is.
	let tapped = false;

	const reduced = () =>
		typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
	// The shared theme switch: data-theme wins, else the device (DESIGN.md "Theme").
	const isDark = () => {
		const t = document.documentElement.dataset.theme;
		if (t === 'dark' || t === 'light') return t === 'dark';
		return matchMedia('(prefers-color-scheme: dark)').matches;
	};

	function fail(reason: Desk3dFallback) {
		onfallback(FALLBACK_WORDS[reason]);
	}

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

	/** Reads a gzipped download, counting progress, and unpacks it. */
	async function gunzip(res: Response): Promise<ArrayBuffer> {
		const total = Number(res.headers.get('content-length')) || 0;
		let seen = 0;
		const count = new TransformStream<Uint8Array, Uint8Array>({
			transform(chunk, ctl) {
				seen += chunk.byteLength;
				if (total) loading = Math.min(99, Math.round((seen / total) * 100));
				ctl.enqueue(chunk);
			}
		});
		const out = res
			.body!.pipeThrough(count)
			.pipeThrough(
				new DecompressionStream('gzip') as unknown as TransformStream<Uint8Array, Uint8Array>
			);
		return await new Response(out).arrayBuffer();
	}

	// The current control's first moving part (a knob or a fader), if it has one.
	const mover = $derived.by((): Desk3dControl | null => {
		if (!set) return null;
		for (const id of ids) {
			const c = set.controls[id];
			if (c?.range) return c;
		}
		return null;
	});
	const value = $derived(mover ? (values[mover.node] ?? 0) : 0);
	function setValue(node: string, v: number) {
		values = { ...values, [node]: v };
		scene?.setValue(node, v);
		onvalue?.(node, v);
	}
	function nudge(dir: 1 | -1, big = false) {
		if (mover) setValue(mover.node, stepValue(mover, value, dir, big));
	}
	function sliderKeys(e: KeyboardEvent) {
		if (!mover) return;
		const map: Record<string, [1 | -1, boolean]> = {
			ArrowUp: [1, false],
			ArrowRight: [1, false],
			ArrowDown: [-1, false],
			ArrowLeft: [-1, false],
			PageUp: [1, true],
			PageDown: [-1, true]
		};
		const m = map[e.key];
		if (e.key === 'Home' || e.key === 'End') {
			e.preventDefault();
			setValue(mover.node, mover.range![e.key === 'Home' ? 0 : 1]);
			return;
		}
		if (!m) return;
		e.preventDefault();
		nudge(m[0], m[1]);
	}

	onMount(() => {
		let gone = false;
		let made: DeskScene | null = null;
		const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
		const why = desk3dFallback({
			webgl: webglWorks(),
			saveData: conn?.saveData,
			deviceMemory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
			gunzip: typeof DecompressionStream === 'function'
		});
		if (why) {
			fail(why);
			return;
		}
		const cleanups: (() => void)[] = [];
		(async () => {
			try {
				const sideRes = await fetch(desk3dUrl(version, 'model.json'));
				if (sideRes.status === 404) return fail('no-model');
				const parsed = sideRes.ok ? parseDesk3d(await sideRes.json()) : null;
				if (!parsed) return fail('load-failed');
				const [glbRes, mod] = await Promise.all([
					fetch(desk3dUrl(version, 'model.glb.gz')),
					import('./desk3d-scene.js')
				]);
				if (!glbRes.ok || !glbRes.body) return fail('load-failed');
				const glb = await gunzip(glbRes);
				if (gone || !canvas) return;
				set = parsed;
				made = await mod.createDeskScene({
					canvas,
					set: parsed,
					glb,
					dark: isDark(),
					reduced,
					owner,
					onframe: () => {
						ring = made ? made.project(ids) : null;
						facing = made ? made.facing() : '';
					},
					onorbit: () => (view = '')
				});
				if (gone) return made.dispose();
				scene = made;
				loading = 100;
				for (const [node, v] of Object.entries(values)) made.setValue(node, v);
				made.highlight(ids);
				if (!made.inView(ids)) {
					view = best;
					made.showPreset(best, true);
				}
				// Light or dark backdrop by the shared switch, and follow it when it changes.
				const watch = new MutationObserver(() => made?.setDark(isDark()));
				watch.observe(document.documentElement, {
					attributes: true,
					attributeFilter: ['data-theme']
				});
				const mq = matchMedia('(prefers-color-scheme: dark)');
				const onScheme = () => made?.setDark(isDark());
				mq.addEventListener('change', onScheme);
				// Draw only while the canvas is on screen and the tab is in front.
				let onScreen = true;
				const pause = () => made?.setPaused(!onScreen || document.hidden);
				const io = new IntersectionObserver(([e]) => {
					onScreen = e.isIntersecting;
					pause();
				});
				io.observe(canvas);
				document.addEventListener('visibilitychange', pause);
				const ro = new ResizeObserver(() => made?.resize());
				ro.observe(wrap!);
				cleanups.push(
					() => watch.disconnect(),
					() => mq.removeEventListener('change', onScheme),
					() => io.disconnect(),
					() => document.removeEventListener('visibilitychange', pause),
					() => ro.disconnect()
				);
			} catch {
				if (!gone) fail('load-failed');
			}
		})();
		return () => {
			gone = true;
			for (const c of cleanups) c();
			made?.dispose();
			scene = null;
		};
	});

	// A new current control: light it, and move the camera only when it cannot be seen (a
	// pick from the list), never after a tap on the desk itself.
	$effect(() => {
		const now = ids;
		const s = scene;
		if (!s) return;
		s.highlight(now);
		if (tapped) {
			tapped = false;
			ring = s.project(now);
			return;
		}
		if (!s.inView(now)) {
			view = best;
			s.showPreset(best);
		}
		ring = s.project(now);
	});

	function preset(v: string) {
		view = v;
		scene?.showPreset(v);
	}
	function step(s: OrbitStep) {
		view = '';
		scene?.step(s);
	}
	function reset() {
		preset('operator-seat');
	}

	// Taps pick; a drag that starts on the current knob or fader moves it; any other drag turns.
	let down: { x: number; y: number; t: number } | null = null;
	let drag: { node: string; start: number; y: number; size: number } | null = null;
	function pointerdown(e: PointerEvent) {
		down = { x: e.clientX, y: e.clientY, t: performance.now() };
		if (!scene || !mover) return;
		const hit = scene.hitNode(e.clientX, e.clientY, [mover.node]);
		if (!hit) return;
		drag = {
			node: hit,
			start: value,
			y: e.clientY,
			size: mover.kind === 'fader' ? scene.travelPx(hit) : 160
		};
		scene.setInteractive(false);
		canvas?.setPointerCapture(e.pointerId);
		e.preventDefault();
	}
	function pointermove(e: PointerEvent) {
		if (!drag || !mover) return;
		setValue(drag.node, dragValue(mover, drag.start, e.clientY - drag.y, drag.size));
	}
	function pointerup(e: PointerEvent) {
		if (drag) {
			drag = null;
			scene?.setInteractive(true);
			down = null;
			return;
		}
		if (!down || !scene) return;
		const still = Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8;
		const quick = performance.now() - down.t < 600;
		down = null;
		if (!still || !quick) return;
		const key = scene.pick(e.clientX, e.clientY);
		if (key && key !== owner.get(ids[0] ?? '')) {
			tapped = true;
			onpick(key);
		}
	}
	function canvasKeys(e: KeyboardEvent) {
		const map: Record<string, OrbitStep> = {
			ArrowLeft: 'left',
			ArrowRight: 'right',
			ArrowUp: 'up',
			ArrowDown: 'down',
			'+': 'in',
			'=': 'in',
			'-': 'out'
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

	const place = $derived(ring ? ringPlace(ring) : null);
	const tagBelow = $derived(place ? place.cy - place.h / 2 < 14 : false);
	const tagLeft = $derived(
		!place
			? { left: 50, x: '-50%' }
			: place.cx < 25
				? { left: place.cx - place.w / 2, x: '0%' }
				: place.cx > 75
					? { left: place.cx + place.w / 2, x: '-100%' }
					: { left: place.cx, x: '-50%' }
	);
	const moveWord = $derived(mover?.kind === 'fader' ? 'Slide it' : 'Turn it');
</script>

<div class="d3">
	<Segmented
		name="desk-3d-view"
		legend="Which view of the 3D desk"
		options={views.map((v) => ({ value: v.id, label: v.label }))}
		value={view}
		onchange={preset}
	/>

	<figure class="pic3d">
		<div class="frame3d" bind:this={wrap}>
			<!-- The control list is the keyboard path to the controls; here the arrow keys turn. -->
			<canvas
				bind:this={canvas}
				tabindex="0"
				aria-label="The sound desk in 3D. {name} is lit. {facing} Arrow keys turn the desk; plus and minus zoom; Home goes back to the seat view."
				aria-describedby="desk3d-alt"
				onpointerdown={pointerdown}
				onpointermove={pointermove}
				onpointerup={pointerup}
				onpointercancel={() => {
					drag = null;
					down = null;
					scene?.setInteractive(true);
				}}
				onkeydown={canvasKeys}
			></canvas>
			{#if !scene}
				<p class="loading" role="status">
					<Icon name="layers" size={16} />
					{loading ? `Loading the 3D desk: ${loading}%` : 'Loading the 3D desk'}
				</p>
			{/if}
			{#if scene && place}
				<span
					class="ring"
					aria-hidden="true"
					style:left="{place.cx}%"
					style:top="{place.cy}%"
					style:width="max(1.5rem, {place.w}%)"
					style:height="max(1.5rem, {place.h}%)"
				></span>
				<span
					class="tag"
					class:below={tagBelow}
					aria-hidden="true"
					style:left="{tagLeft.left}%"
					style:--tx={tagLeft.x}
					style:top="{tagBelow ? place.cy + place.h / 2 : place.cy - place.h / 2}%"
				>
					{name}
				</span>
			{/if}
		</div>
		<figcaption id="desk3d-alt" class="visually-hidden" aria-live="polite">
			{facing}
			{ring
				? `${name} is lit in this view.`
				: `${name} is not in this view; pick a view or turn the desk.`}
		</figcaption>
	</figure>

	<div class="pad" role="group" aria-label="Move the 3D desk">
		<button type="button" onclick={() => step('left')}>
			<Icon name="arrow-left" size={16} />Turn left
		</button>
		<button type="button" onclick={() => step('right')}>
			<Icon name="arrow-right" size={16} />Turn right
		</button>
		<button type="button" onclick={() => step('up')}>
			<Icon name="arrow-up" size={16} />Tilt up
		</button>
		<button type="button" onclick={() => step('down')}>
			<Icon name="arrow-down" size={16} />Tilt down
		</button>
		<button type="button" onclick={() => step('in')}><Icon name="plus" size={16} />Zoom in</button>
		<button type="button" onclick={() => step('out')}>
			<Icon name="minus" size={16} />Zoom out
		</button>
		<button type="button" onclick={reset}><Icon name="history" size={16} />Reset</button>
	</div>

	{#if scene && mover}
		<div class="move" role="group" aria-label="{moveWord}: {name}">
			<button
				type="button"
				onclick={() => nudge(-1)}
				aria-label="{mover.kind === 'fader' ? 'Down' : 'Turn left'} a little"
			>
				<Icon name={mover.kind === 'fader' ? 'arrow-down' : 'arrow-left'} size={16} />
			</button>
			<div
				class="readout"
				role="slider"
				tabindex="0"
				aria-label="{moveWord}: {name} (a picture only, no sound)"
				aria-valuemin={0}
				aria-valuemax={100}
				aria-valuenow={Math.round(valueShare(mover, value) * 100)}
				aria-valuetext={valueWords(mover, value)}
				onkeydown={sliderKeys}
			>
				<span class="move-word">{moveWord}</span>
				<span class="move-val">{valueWords(mover, value)}</span>
				<span class="bar" aria-hidden="true">
					<span style:width="{valueShare(mover, value) * 100}%"></span>
				</span>
			</div>
			<button
				type="button"
				onclick={() => nudge(1)}
				aria-label="{mover.kind === 'fader' ? 'Up' : 'Turn right'} a little"
			>
				<Icon name={mover.kind === 'fader' ? 'arrow-up' : 'arrow-right'} size={16} />
			</button>
		</div>
		<p class="note">
			Drag the lit {mover.kind === 'fader' ? 'fader' : 'knob'}, use the arrows, or the arrow keys on
			the readout. Nothing is played or saved.
		</p>
	{/if}
</div>

<style>
	.d3 {
		/* The pretend picture keeps its own palette; the hub tokens do not apply to it. */
		--frame3d-bg: #24272c;
		display: grid;
		gap: var(--s-3);
		min-width: 0;
	}
	.pic3d {
		/* The same ring as the picture view (DeskExplore), with a lighter dim: the lit room and the
		   control's own glow already pick it out. */
		--desk-dim: rgb(10 14 22 / 0.14);
		position: relative;
		margin: 0;
		min-width: 0;
	}
	:global(:root[data-theme='dark']) .pic3d {
		--desk-dim: rgb(10 14 22 / 0.2);
	}
	@media (prefers-color-scheme: dark) {
		:global(:root:not([data-theme='light'])) .pic3d {
			--desk-dim: rgb(10 14 22 / 0.2);
		}
	}
	.frame3d {
		position: relative;
		aspect-ratio: 3 / 2;
		overflow: hidden;
		border-radius: var(--r-lg);
		background: var(--frame3d-bg);
		box-shadow: var(--elev-raised);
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
		outline: 3px solid var(--acc);
		outline-offset: -3px;
		border-radius: var(--r-lg);
	}
	.loading {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--s-2);
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.ring {
		position: absolute;
		transform: translate(-50%, -50%);
		border-radius: var(--r-sm);
		--own-shadow: 0 0 0 2px var(--white), 0 0 0 5px var(--acc), 0 0 0 100vmax var(--desk-dim);
		box-shadow: var(--own-shadow);
		pointer-events: none;
	}
	.tag {
		position: absolute;
		transform: translate(var(--tx, -50%), calc(-100% - 10px));
		max-width: 70%;
		padding: var(--s-h) var(--s-2);
		border-radius: var(--r-pill);
		background: var(--acc);
		color: var(--btnink);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		pointer-events: none;
	}
	.tag.below {
		transform: translate(var(--tx, -50%), 10px);
	}
	.pad {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(6.5rem, 1fr));
		gap: var(--s-2);
	}
	.pad button,
	.move button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--s-2);
		min-height: 44px;
		padding: var(--s-1) var(--s-2);
		text-align: center;
		border: 1px solid var(--ctl);
		border-radius: var(--r-sm);
		background: var(--sf);
		color: var(--ink);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		cursor: pointer;
	}
	.pad button:hover,
	.move button:hover {
		border-color: var(--acc);
	}
	.pad button:focus-visible,
	.move button:focus-visible,
	.readout:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.move {
		display: grid;
		grid-template-columns: 44px minmax(0, 1fr) 44px;
		gap: var(--s-2);
		align-items: stretch;
	}
	.move button {
		padding: 0;
		min-width: 44px;
	}
	.readout {
		display: grid;
		grid-template-columns: auto 1fr;
		align-items: center;
		gap: var(--s-h) var(--s-3);
		min-height: 44px;
		padding: var(--s-2) var(--s-3);
		border: 1px solid var(--ctl);
		border-radius: var(--r-sm);
		background: var(--sf);
	}
	.move-word {
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.move-val {
		color: var(--ink2);
		font-size: var(--t-sm);
		text-align: right;
	}
	.bar {
		grid-column: 1 / -1;
		height: 6px;
		border-radius: var(--r-pill);
		background: var(--ln);
		overflow: hidden;
	}
	.bar span {
		transition: width var(--dur-2) var(--ease-out);
		display: block;
		height: 100%;
		background: var(--acc);
	}
	@media (prefers-reduced-motion: reduce) {
		.bar span {
			transition: none;
		}
	}
	.note {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
