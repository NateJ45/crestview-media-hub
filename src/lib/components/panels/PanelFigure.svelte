<script lang="ts">
	// A panel trainer's drawing (DESIGN.md "Panel trainers"): the panel's data as one dark console
	// face, with a real <button> over every control (aria-label, 44px hit area at the smallest
	// drawing on touch, 40px with a mouse). The SVG under the buttons draws only the shapes (wells, slots, screens, sockets);
	// every word on the face is real text at a real size, so the drawing never shrinks a label.
	// Below its smallest size (MIN_SCALE; MOUSE_SCALE with a mouse) the face scrolls sideways inside its own box, never the
	// page; the list of controls beside it is the complete alternative. No colour carries a state
	// without a word: a ringed control also says "This one" in the list and the words.
	import { MIN_SCALE, MOUSE_SCALE, type Panel } from '#lib/panels/index.js';

	let {
		panel,
		selected = null,
		ringed = [],
		mine = null,
		dim = null,
		disabled = false,
		onpick
	}: {
		panel: Panel;
		/** The control whose words are showing. */
		selected?: string | null;
		/** Controls to ring (the right answers, after a pick in Find it). */
		ringed?: readonly string[];
		/** The control picked in Find it when it was not the one. */
		mine?: string | null;
		/** When set, controls outside these ids are dimmed (the group chosen). */
		dim?: ReadonlySet<string> | null;
		disabled?: boolean;
		onpick: (id: string) => void;
	} = $props();

	const W = $derived(panel.width);
	const H = $derived(panel.height);
	const pct = (v: number, of: number) => `${(v / of) * 100}%`;
	/** The slot cap's place on a fader: about two thirds up. */
	const capY = (b: { y: number; h: number }) => b.y + b.h * 0.12 + b.h * 0.66 * 0.34 - 13;
</script>

<div class="scroll">
	<div
		class="panel"
		role="group"
		aria-label="{panel.name}, front panel"
		style:aspect-ratio="{panel.width} / {panel.height}"
		style:--min-touch="{Math.round(panel.width * MIN_SCALE)}px"
		style:--min-mouse="{Math.round(panel.width * MOUSE_SCALE)}px"
	>
		<svg viewBox="0 0 {W} {H}" preserveAspectRatio="none" aria-hidden="true" focusable="false">
			{#each panel.groups as g (g.id)}
				<rect class="frame" x={g.box.x} y={g.box.y} width={g.box.w} height={g.box.h} rx="14" />
			{/each}
			{#each panel.controls as c (c.id)}
				{#if c.shape === 'button'}
					<rect
						class="well"
						x={c.box.x + 2}
						y={c.box.y + 2}
						width={c.box.w - 4}
						height={c.box.h - 4}
						rx="10"
					/>
				{:else if c.shape === 'round'}
					<circle
						class="well"
						cx={c.box.x + c.box.w / 2}
						cy={c.box.y + c.box.h / 2}
						r={Math.min(c.box.w, c.box.h) / 2 - 2}
					/>
				{:else if c.shape === 'knob'}
					<circle
						class="well"
						cx={c.box.x + c.box.w / 2}
						cy={c.box.y + c.box.h / 2}
						r={Math.min(c.box.w, c.box.h) / 2 - 4}
					/>
					<line
						class="mark"
						x1={c.box.x + c.box.w / 2}
						y1={c.box.y + c.box.h / 2}
						x2={c.box.x + c.box.w / 2}
						y2={c.box.y + 8}
					/>
				{:else if c.shape === 'fader'}
					<rect
						class="slot"
						x={c.box.x + c.box.w / 2 - 5}
						y={c.box.y + c.box.h * 0.12}
						width="10"
						height={c.box.h * 0.66}
						rx="5"
					/>
					<rect
						class="cap"
						x={c.box.x + c.box.w / 2 - 24}
						y={capY(c.box)}
						width="48"
						height="26"
						rx="6"
					/>
				{:else if c.shape === 'port'}
					<rect
						class="port"
						x={c.box.x + 10}
						y={c.box.y + 8}
						width={c.box.w - 20}
						height={c.box.h - 30}
						rx="4"
					/>
				{:else}
					<rect
						class="screen"
						x={c.box.x + 2}
						y={c.box.y + 2}
						width={c.box.w - 4}
						height={c.box.h - 4}
						rx="8"
					/>
				{/if}
			{/each}
		</svg>

		{#each panel.groups as g (g.id)}
			<span class="gcap" style:left={pct(g.box.x + 14, W)} style:top={pct(g.box.y + 8, H)}>
				{g.label}
			</span>
		{/each}

		{#each panel.controls as c (c.id)}
			<button
				type="button"
				class="ctl {c.shape}"
				class:sel={selected === c.id}
				class:ring={ringed.includes(c.id)}
				class:mine={mine === c.id}
				class:dim={!!dim && !dim.has(c.id)}
				data-control={c.id}
				aria-label={c.label}
				aria-pressed={selected === null ? undefined : selected === c.id}
				{disabled}
				style:left={pct(c.box.x, W)}
				style:top={pct(c.box.y, H)}
				style:width={pct(c.box.w, W)}
				style:height={pct(c.box.h, H)}
				onclick={() => onpick(c.id)}
			>
				<span class="txt" aria-hidden="true">{c.short ?? c.label}</span>
			</button>
		{/each}
	</div>
</div>

<style>
	.scroll {
		overflow-x: auto;
		border-radius: var(--r-lg);
		/* A focus ring on the edge control is never cut off by the scroll box. */
		padding: var(--s-1);
		margin: calc(var(--s-1) * -1);
	}
	.panel {
		position: relative;
		width: 100%;
		min-width: var(--min-mouse);
		background: var(--face);
		color: var(--faceink);
		border-radius: var(--r-lg);
		box-shadow: inset 0 0 0 var(--ring-w-1) var(--side-line);
	}
	@media (pointer: coarse) {
		.panel {
			min-width: var(--min-touch);
		}
	}
	svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		display: block;
	}
	svg :global(*) {
		vector-effect: non-scaling-stroke;
	}
	.frame {
		fill: none;
		stroke: var(--faceink);
		stroke-opacity: 0.22;
		stroke-width: var(--ring-w-1h);
	}
	.well {
		fill: var(--faceink);
		fill-opacity: 0.12;
		stroke: var(--faceink);
		stroke-opacity: 0.35;
		stroke-width: var(--ring-w-1);
	}
	.mark {
		stroke: var(--faceink);
		stroke-width: var(--ring-w-2);
		stroke-linecap: round;
	}
	.slot {
		fill: var(--faceink);
		fill-opacity: 0.28;
	}
	.cap {
		fill: var(--faceink);
		fill-opacity: 0.78;
	}
	.port {
		fill: var(--face);
		stroke: var(--faceink);
		stroke-opacity: 0.6;
		stroke-width: var(--ring-w-2);
	}
	.screen {
		fill: var(--face);
		stroke: var(--faceink);
		stroke-opacity: 0.5;
		stroke-width: var(--ring-w-2);
	}
	.gcap {
		position: absolute;
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		line-height: var(--lh-body);
		color: var(--faceink);
		opacity: 0.85;
		pointer-events: none;
		white-space: nowrap;
	}
	.ctl {
		position: absolute;
		display: flex;
		align-items: center;
		justify-content: center;
		margin: 0;
		padding: 0;
		border: 0;
		background: transparent;
		color: var(--faceink);
		font: inherit;
		cursor: pointer;
		border-radius: var(--r-sm);
		transition:
			background-color var(--dur-1) var(--ease-out),
			opacity var(--dur-2) var(--ease-out);
	}
	.ctl.round {
		border-radius: 50%;
	}
	.ctl.fader {
		align-items: flex-end;
	}
	.ctl.port,
	.ctl.screen {
		align-items: flex-end;
	}
	.ctl.port {
		padding-bottom: var(--s-1);
	}
	.ctl.screen {
		align-items: center;
	}
	.txt {
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		line-height: var(--lh-body);
		white-space: nowrap;
		pointer-events: none;
	}
	.ctl:hover:not(:disabled) {
		background: color-mix(
			in srgb,
			var(--faceink) 14%,
			transparent
		); /* raw-ok: a hover wash in the ink */
	}
	.ctl:focus-visible {
		outline: 3px solid var(--faceink);
		outline-offset: 2px;
	}
	.ctl.sel {
		background: color-mix(
			in srgb,
			var(--faceink) 22%,
			transparent
		); /* raw-ok: a selected wash in the ink */
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--faceink);
	}
	.ctl.ring {
		outline: 3px solid var(--faceink);
		outline-offset: 3px;
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--faceink);
	}
	.ctl.mine {
		outline: 3px dashed var(--faceink);
		outline-offset: 3px;
	}
	.ctl.dim {
		opacity: 0.35;
	}
	.ctl:disabled {
		cursor: default;
	}
	@media (prefers-reduced-motion: reduce) {
		.ctl {
			transition: none;
		}
	}
</style>
