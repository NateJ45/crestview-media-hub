<script lang="ts">
	// "Frame it": drag, zoom and level a frame on a drawn stage, then check it; or pick the
	// better of two. No clock. Touch (drag, pinch), mouse (drag, wheel), keyboard (arrows, plus,
	// minus, square brackets) and buttons all do the same things. Guides show after checking,
	// and all the time in learn mode.
	import Icon from '../Icon.svelte';
	import Stage from './Stage.svelte';
	import { Button } from '../ui/index.js';
	import {
		checkFrame,
		clampFrame,
		frameHeight,
		frameScore,
		idealFrame,
		PAIRS,
		SCENES,
		scoreRounds,
		WORLD,
		type Frame
	} from '#lib/practice/frame-it.js';
	import { appear } from '#lib/motion.js';
	import { playSound } from '#lib/sound.js';

	let { learn, finish }: { learn: boolean; finish: (score: number, notes?: string[]) => void } =
		$props();

	let part = $state('frame');
	let at = $state(0);
	let frame = $state<Frame>({ ...SCENES[0].start });
	let shown = $state(false);
	let picked = $state<number | null>(null);
	let scores: number[] = [];

	const scene = $derived(SCENES[at % SCENES.length]);
	const pair = $derived(PAIRS[at % PAIRS.length]);
	const pairScene = $derived(SCENES.find((s) => s.id === pair.scene)!);
	const checks = $derived(checkFrame(scene, frame));
	const h = $derived(frameHeight(frame.w));
	const ideal = $derived(idealFrame(scene));
	const reveal = $derived(learn || shown);
	const total = $derived(part === 'frame' ? SCENES.length : PAIRS.length);

	function setPart(v: string) {
		part = v;
		at = 0;
		scores = [];
		shown = false;
		picked = null;
		frame = { ...SCENES[0].start };
	}

	function change(patch: Partial<Frame>) {
		if (shown && !learn) return;
		frame = clampFrame({ ...frame, ...patch });
	}
	const move = (dx: number, dy: number) => change({ x: frame.x + dx, y: frame.y + dy });
	const zoom = (factor: number) => change({ w: frame.w * factor });
	const tilt = (d: number) => change({ tilt: frame.tilt + d });

	function check() {
		shown = true;
		scores = [...scores, frameScore(checks)];
		playSound('tick');
	}

	function pick(i: number) {
		if (picked !== null) return;
		picked = i;
		scores = [...scores, i === pair.better ? 100 : 0];
		playSound('tick');
	}

	function next() {
		if (at + 1 >= total) {
			if (learn) return setPart(part);
			const s = scoreRounds(scores);
			const right = scores.filter((x) => x === 100).length;
			return finish(s.score, [
				part === 'frame'
					? `${right} of ${scores.length} shots passed every check.`
					: `${right} of ${scores.length} picked.`
			]);
		}
		at += 1;
		shown = false;
		picked = null;
		frame = { ...SCENES[at % SCENES.length].start };
	}

	// ---------- pointer: drag to move, two fingers to zoom ----------
	const pointers = new Map<number, { x: number; y: number }>();
	let pinch = 0;
	function down(e: PointerEvent) {
		(e.currentTarget as Element).setPointerCapture(e.pointerId);
		pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
		pinch = 0;
	}
	function drag(e: PointerEvent) {
		const was = pointers.get(e.pointerId);
		if (!was) return;
		const box = (e.currentTarget as Element).getBoundingClientRect();
		pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
		if (pointers.size === 2) {
			const [a, b] = [...pointers.values()];
			const d = Math.hypot(a.x - b.x, a.y - b.y);
			if (pinch) zoom(pinch / d);
			pinch = d;
			return;
		}
		move(((e.clientX - was.x) * WORLD.w) / box.width, ((e.clientY - was.y) * WORLD.h) / box.height);
	}
	function up(e: PointerEvent) {
		pointers.delete(e.pointerId);
		pinch = 0;
	}
	function wheel(node: Element) {
		const on = (e: Event) => {
			e.preventDefault();
			zoom((e as WheelEvent).deltaY > 0 ? 1.06 : 0.94);
		};
		node.addEventListener('wheel', on, { passive: false });
		return { destroy: () => node.removeEventListener('wheel', on) };
	}
	function key(e: KeyboardEvent) {
		const step = e.shiftKey ? 8 : 2;
		const acts: Record<string, () => void> = {
			ArrowLeft: () => move(-step, 0),
			ArrowRight: () => move(step, 0),
			ArrowUp: () => move(0, -step),
			ArrowDown: () => move(0, step),
			'+': () => zoom(0.93),
			'=': () => zoom(0.93),
			'-': () => zoom(1.07),
			'[': () => tilt(-1),
			']': () => tilt(1),
			Enter: () => {
				if (!learn && !shown) check();
			}
		};
		if (!acts[e.key]) return;
		e.preventDefault();
		acts[e.key]();
	}

	const box = (f: Frame) => ({
		x: f.x - f.w / 2,
		y: f.y - frameHeight(f.w) / 2,
		w: f.w,
		h: frameHeight(f.w)
	});
	const thirds = [1 / 3, 2 / 3];
</script>

{#snippet view(s: (typeof SCENES)[number], f: Frame, guides: boolean, label: string)}
	{@const b = box(f)}
	<svg viewBox="{b.x} {b.y} {b.w} {b.h}" class="view" role="img" aria-label={label}>
		<g transform="rotate({-f.tilt} {f.x} {f.y})"><Stage scene={s} /></g>
		{#if guides}
			{#each thirds as t (t)}
				<line class="third" x1={b.x + b.w * t} y1={b.y} x2={b.x + b.w * t} y2={b.y + b.h} />
				<line class="third" x1={b.x} y1={b.y + b.h * t} x2={b.x + b.w} y2={b.y + b.h * t} />
			{/each}
		{/if}
	</svg>
{/snippet}

<div class="frameit">
	<div class="top">
		<!-- Play and Learn is the one switch; the other half of the drill is a quiet link. -->
		<Button variant="quiet" size="sm" onclick={() => setPart(part === 'frame' ? 'pick' : 'frame')}>
			{part === 'frame' ? 'Switch to Pick the better' : 'Switch to Frame the shot'}
		</Button>
		<span class="count">{(at % total) + 1} of {total}</span>
	</div>

	{#if part === 'frame'}
		<p class="ask"><strong>{scene.title}.</strong> {scene.words}</p>
		<div class="two">
			<figure>
				<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
				<svg
					viewBox="0 0 {WORLD.w} {WORLD.h}"
					class="stage"
					tabindex="0"
					role="application"
					aria-label="Stage with your frame. Arrow keys move it, plus and minus resize it, square brackets level it, Enter checks it."
					onpointerdown={down}
					onpointermove={drag}
					onpointerup={up}
					onpointercancel={up}
					onkeydown={key}
					use:wheel
				>
					<Stage {scene} />
					<path
						class="dim"
						fill-rule="evenodd"
						d="M0 0H{WORLD.w}V{WORLD.h}H0Z M{frame.x - frame.w / 2} {frame.y -
							h / 2}h{frame.w}v{h}h{-frame.w}Z"
					/>
					{#if shown}
						<rect
							class="ideal"
							x={ideal.x - ideal.w / 2}
							y={ideal.y - frameHeight(ideal.w) / 2}
							width={ideal.w}
							height={frameHeight(ideal.w)}
						/>
					{/if}
					<g transform="rotate({frame.tilt} {frame.x} {frame.y})">
						<rect
							class="frame"
							x={frame.x - frame.w / 2}
							y={frame.y - h / 2}
							width={frame.w}
							height={h}
						/>
					</g>
				</svg>
				<figcaption>The stage: drag the frame{shown ? '. Dashed: one good answer' : ''}</figcaption>
			</figure>
			<figure>
				{@render view(scene, frame, reveal, 'What the camera sees')}
				<figcaption>Camera view{reveal ? ' with thirds' : ''}</figcaption>
			</figure>
		</div>

		<div class="pad" role="group" aria-label="Move, size and level the frame">
			<Button
				variant="secondary"
				size="sm"
				icon="arrow-left"
				aria-label="Move left"
				onclick={() => move(-3, 0)}
			>
				Left
			</Button>
			<Button
				variant="secondary"
				size="sm"
				icon="arrow-right"
				aria-label="Move right"
				onclick={() => move(3, 0)}
			>
				Right
			</Button>
			<Button
				variant="secondary"
				size="sm"
				icon="arrow-up"
				aria-label="Move up"
				onclick={() => move(0, -3)}
			>
				Up
			</Button>
			<Button
				variant="secondary"
				size="sm"
				icon="arrow-down"
				aria-label="Move down"
				onclick={() => move(0, 3)}
			>
				Down
			</Button>
			<Button variant="secondary" size="sm" icon="plus" onclick={() => zoom(0.9)}>Zoom in</Button>
			<Button variant="secondary" size="sm" onclick={() => zoom(1.1)}>Zoom out</Button>
			<Button variant="secondary" size="sm" onclick={() => tilt(-1)}>Tilt left</Button>
			<Button variant="secondary" size="sm" onclick={() => tilt(1)}>Tilt right</Button>
		</div>

		{#if reveal}
			<ul class="checks" in:appear aria-live="polite">
				{#each checks as c (c.id)}
					<li class:ok={c.ok}>
						<Icon name={c.ok ? 'check' : 'target'} size={16} />
						<strong>{c.label}</strong>
						<span>{c.words}</span>
					</li>
				{/each}
			</ul>
			<p class="why">{scene.why}</p>
		{/if}
		<div class="row">
			{#if !learn && !shown}
				<Button icon="check" onclick={check}>Check my shot</Button>
			{:else}
				<Button iconEnd="arrow-right" onclick={next}>
					{at + 1 >= total ? (learn ? 'Start over' : 'See result') : 'Next scene'}
				</Button>
			{/if}
		</div>
	{:else}
		<p class="ask"><strong>{pair.question}</strong> {pairScene.words}</p>
		<div class="two">
			{#each pair.frames as f, i (`${pair.id}:${i}`)}
				<button
					type="button"
					class="choice"
					class:right={picked !== null && i === pair.better}
					aria-pressed={picked === i}
					onclick={() => pick(i)}
				>
					{@render view(
						pairScene,
						f,
						learn || picked !== null,
						`Framing ${i === 0 ? 'A' : 'B'}: ${checkFrame(pairScene, f)
							.map((c) => `${c.label} ${c.words}`)
							.join(', ')}`
					)}
					<span class="cap">
						{#if picked !== null && i === pair.better}<Icon name="check" size={16} /> Better{:else}Framing
							{i === 0 ? 'A' : 'B'}{/if}
					</span>
				</button>
			{/each}
		</div>
		{#if picked !== null}
			<p class="why" role="status" in:appear>
				{picked === pair.better ? 'Yes.' : 'The other one.'}
				{pair.why}
			</p>
			<div class="row">
				<Button iconEnd="arrow-right" onclick={next}>
					{at + 1 >= total ? (learn ? 'Start over' : 'See result') : 'Next pair'}
				</Button>
			</div>
		{:else if learn}
			<p class="why">Look for headroom, room in front of the eyes, size and a level floor.</p>
		{/if}
	{/if}
</div>

<style>
	.frameit {
		/* The pretend picture keeps its own palette; the hub tokens do not apply to it. */
		--dim-fill: rgba(5, 8, 16, 0.5);
		--ideal-line: #ffd166;
		display: grid;
		gap: var(--s-3);
		min-height: 22rem;
		align-content: start;
	}
	p,
	figure {
		margin: 0;
	}
	figure {
		display: grid;
		gap: var(--s-2);
		align-content: start;
	}
	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
	}
	.count,
	figcaption {
		font-size: var(--t-sm);
		color: var(--ink3);
	}
	.two {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
		gap: var(--s-3);
	}
	svg {
		display: block;
		width: 100%;
		height: auto;
		aspect-ratio: 16 / 9;
		border-radius: var(--r-sm);
		overflow: hidden;
	}
	.stage {
		touch-action: none;
		cursor: grab;
	}
	.stage:active {
		cursor: grabbing;
	}
	.dim {
		fill: var(--dim-fill);
		pointer-events: none;
	}
	.frame {
		fill: none;
		stroke: var(--white);
		stroke-width: 1;
	}
	.ideal {
		fill: none;
		stroke: var(--ideal-line);
		stroke-width: 0.8;
		stroke-dasharray: 3 2;
	}
	.third {
		stroke: color-mix(in srgb, var(--white) 70%, transparent);
		stroke-width: 0.5;
		vector-effect: non-scaling-stroke;
	}
	.pad {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: var(--s-2);
	}
	.checks {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 13rem), 1fr));
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.checks li {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		padding: var(--s-2) var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-sm);
		color: var(--warn);
		font-size: var(--t-sm);
	}
	.checks li.ok {
		color: var(--game-sky);
	}
	.checks strong {
		color: var(--ink);
	}
	.checks span {
		margin-left: auto;
		text-align: right;
	}
	.why {
		color: var(--ink2);
	}
	@media (max-width: 639.98px) {
		.pad {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	.row {
		display: flex;
		justify-content: center;
		gap: var(--s-3);
	}
	.choice {
		display: grid;
		gap: var(--s-2);
		padding: var(--s-2);
		border: 2px solid var(--ln);
		border-radius: var(--r-lg);
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
		transition: border-color var(--dur-2) var(--ease-out);
	}
	.choice[aria-pressed='true'] {
		border-color: var(--acc);
	}
	.choice.right {
		border-color: var(--game-sky);
	}
	.cap {
		display: flex;
		justify-content: center;
		align-items: center;
		gap: var(--s-1);
		font-weight: var(--w-semi);
	}
</style>
