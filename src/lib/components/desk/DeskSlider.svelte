<script lang="ts">
	// One practice control for the desk trainer's Try it mode (DESIGN.md "Sound desk trainer"):
	// a knob, a fader or a line, over a list of stops. It is a real slider (role="slider") with
	// its value in words for a screen reader. Arrows move one stop, Page Up and Page Down move
	// `big` stops, Home and End go to the ends. A pointer can tap the track or drag (a knob drags
	// up and down), and the minus and plus buttons do the same without dragging (WCAG 2.5.7).
	import IconButton from '#lib/components/ui/IconButton.svelte';
	import { clamp } from '#lib/desk-try.js';

	type Kind = 'line' | 'fader' | 'knob';

	let {
		label,
		count,
		index = $bindable(0),
		text,
		kind = 'line',
		big = 6,
		marks = [],
		short,
		spoken
	}: {
		/** The control's name, shown and spoken ("Gain"). */
		label: string;
		/** How many stops. */
		count: number;
		/** The current stop. */
		index?: number;
		/** The value in words for stop `i`, shown and spoken ("32 dB"). */
		text: (i: number) => string;
		kind?: Kind;
		/** Stops moved by Page Up and Page Down. */
		big?: number;
		/** Labelled marks along a fader or line ("0 unity"), by stop. */
		marks?: { at: number; label: string }[];
		/** A shorter name for the minus and plus buttons, when `label` is long. */
		short?: string;
		/** What a screen reader hears for stop `i`, when it says more than `text`. */
		spoken?: (i: number) => string;
	} = $props();

	const uid = $props.id();
	const labelId = `${uid}-label`;
	const last = $derived(Math.max(1, count - 1));
	const frac = $derived(clamp(index, 0, last) / last);
	const valueText = $derived(text(index));
	const spokenText = $derived(spoken ? spoken(index) : valueText);
	const name = $derived(short ?? label);

	let track: HTMLElement | undefined = $state();
	let drag: { y: number; i: number } | null = $state(null);

	function set(i: number) {
		index = clamp(Math.round(i), 0, count - 1);
	}

	function onkeydown(e: KeyboardEvent) {
		const moves: Record<string, number> = {
			ArrowRight: index + 1,
			ArrowUp: index + 1,
			ArrowLeft: index - 1,
			ArrowDown: index - 1,
			PageUp: index + big,
			PageDown: index - big,
			Home: 0,
			End: count - 1
		};
		if (!(e.key in moves)) return;
		e.preventDefault();
		set(moves[e.key]);
	}

	function fromPointer(e: PointerEvent) {
		if (!track) return index;
		const r = track.getBoundingClientRect();
		const f =
			kind === 'fader'
				? 1 - (e.clientY - r.top) / Math.max(1, r.height)
				: (e.clientX - r.left) / Math.max(1, r.width);
		return clamp(f, 0, 1) * last;
	}

	function onpointerdown(e: PointerEvent) {
		if (e.button !== 0 || !track) return;
		track.setPointerCapture(e.pointerId);
		drag = { y: e.clientY, i: index };
		if (kind !== 'knob') set(fromPointer(e));
	}

	function onpointermove(e: PointerEvent) {
		if (!drag) return;
		// A knob turns with an up-and-down drag: 160px is the whole sweep.
		if (kind === 'knob') set(drag.i + ((drag.y - e.clientY) / 160) * last);
		else set(fromPointer(e));
	}

	const end = () => (drag = null);

	// The knob's sweep: 270 degrees, from bottom left round to bottom right.
	const ARC = 'M 22.4 77.6 A 38 38 0 1 1 77.6 77.6';
	const angle = $derived(-135 + 270 * frac);
</script>

<div class="ds ds-{kind}" class:dragging={drag !== null}>
	<div class="ds-head">
		<span class="ds-label" id={labelId}>{label}</span>
		<output class="ds-value" aria-hidden="true">{valueText}</output>
	</div>
	<div class="ds-row">
		<IconButton
			icon="minus-circle"
			label="Lower {name}"
			disabled={index <= 0}
			onclick={() => set(index - 1)}
		/>
		<div
			class="ds-track"
			bind:this={track}
			role="slider"
			tabindex="0"
			aria-labelledby={labelId}
			aria-valuemin={0}
			aria-valuemax={count - 1}
			aria-valuenow={index}
			aria-valuetext={spokenText}
			aria-orientation={kind === 'fader' ? 'vertical' : 'horizontal'}
			{onkeydown}
			{onpointerdown}
			{onpointermove}
			onpointerup={end}
			onpointercancel={end}
			onlostpointercapture={end}
			style:--f={frac}
		>
			{#if kind === 'knob'}
				<svg class="knob" viewBox="0 0 100 100" aria-hidden="true">
					<path class="arc-bg" d={ARC} pathLength="100" />
					<path class="arc-fill" d={ARC} pathLength="100" stroke-dasharray="{frac * 100} 100" />
					<g class="cap" style:transform="rotate({angle}deg)">
						<circle cx="50" cy="50" r="27" />
						<line x1="50" y1="50" x2="50" y2="27" />
					</g>
				</svg>
			{:else}
				<span class="rail" aria-hidden="true"><span class="fill"></span></span>
				{#each marks as m (m.at)}
					<span class="mark" style:--m={m.at / last} aria-hidden="true">
						<span class="tick"></span><span class="mark-word">{m.label}</span>
					</span>
				{/each}
				<span class="thumb" aria-hidden="true"></span>
			{/if}
		</div>
		<IconButton
			icon="plus"
			label="Raise {name}"
			disabled={index >= count - 1}
			onclick={() => set(index + 1)}
		/>
	</div>
</div>

<style>
	.ds {
		display: grid;
		gap: var(--s-1h);
		min-width: 0;
	}
	.ds-head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--s-2);
	}
	.ds-label {
		font-weight: var(--w-semi);
	}
	.ds-value {
		font-variant-numeric: tabular-nums;
		color: var(--ink2);
	}
	.ds-row {
		display: flex;
		align-items: center;
		gap: var(--s-2);
	}
	.ds-track {
		position: relative;
		flex: 1;
		min-width: 0;
		border-radius: var(--r-sm);
		cursor: pointer;
		touch-action: pan-y;
	}
	.ds-track:focus-visible {
		outline-offset: 4px;
	}

	/* Line: a horizontal rail with a round thumb; the whole 44px band takes taps. */
	.ds-line .ds-track {
		height: var(--tap);
	}
	.ds-line .rail {
		position: absolute;
		inset: calc(50% - 3px) 11px auto; /* raw-ok: positions a part of the drawn slider on its picture */
		height: 6px;
		border-radius: var(--r-pill);
		background: var(--well);
		box-shadow: var(--well-shadow);
	}
	.ds-line .fill {
		position: absolute;
		inset: 0 auto 0 0;
		width: calc(var(--f) * 100%);
		border-radius: inherit;
		background: var(--acc);
	}
	.ds-line .thumb {
		position: absolute;
		top: calc(50% - 11px); /* raw-ok: positions a part of the drawn slider on its picture */
		left: calc(
			11px + var(--f) * (100% - 22px) - 11px
		); /* raw-ok: positions a part of the drawn slider on its picture */
		width: 22px;
		height: 22px;
		border-radius: 50%;
		background: var(--sf);
		border: 3px solid var(--acc);
		--own-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
		box-shadow: var(--own-shadow);
	}
	.ds-line .mark {
		position: absolute;
		left: calc(
			11px + var(--m) * (100% - 22px)
		); /* raw-ok: positions a part of the drawn slider on its picture */
		bottom: calc(var(--s-h) * -1);
		transform: translateX(-50%);
		font-size: var(--t-xs);
		color: var(--ink3);
	}

	/* Fader: a tall slot with a cap; unity and the other marks sit to the left. */
	.ds-fader .ds-row {
		flex-direction: column-reverse;
	}
	.ds-fader .ds-track {
		flex: none;
		width: 100%;
		height: 14rem;
		touch-action: none;
	}
	.ds-fader .rail {
		position: absolute;
		inset: 14px auto 14px calc(70% - 3px); /* raw-ok: positions a part of the drawn slider on its picture */
		width: 6px;
		border-radius: var(--r-pill);
		background: var(--well);
		box-shadow: var(--well-shadow);
	}
	.ds-fader .fill {
		position: absolute;
		inset: auto 0 0;
		height: calc(var(--f) * 100%);
		border-radius: inherit;
		background: var(--acc);
	}
	.ds-fader .thumb {
		position: absolute;
		left: calc(70% - 26px); /* raw-ok: positions a part of the drawn slider on its picture */
		bottom: calc(
			var(--f) * (100% - 28px)
		); /* raw-ok: positions a part of the drawn slider on its picture */
		width: 52px;
		height: 28px;
		border-radius: var(--r-xs);
		background: linear-gradient(var(--sf2), var(--sf));
		border: 2px solid var(--ink2);
		--own-shadow: 0 2px 4px rgba(0, 0, 0, 0.3);
		box-shadow: var(--own-shadow);
	}
	.ds-fader .thumb::after {
		content: '';
		position: absolute;
		inset: calc(50% - 1px) var(--s-1h) auto;
		height: 2px;
		background: var(--ink);
	}
	.ds-fader .mark {
		position: absolute;
		right: calc(30% + 30px); /* raw-ok: positions a part of the drawn slider on its picture */
		bottom: calc(
			14px + var(--m) * (100% - 28px)
		); /* raw-ok: positions a part of the drawn slider on its picture */
		transform: translateY(50%);
		display: flex;
		flex-direction: row-reverse;
		align-items: center;
		gap: var(--s-1h);
		font-size: var(--t-xs);
		color: var(--ink2);
		white-space: nowrap;
	}
	.ds-fader .tick {
		width: 12px;
		height: 2px;
		background: var(--ink3);
	}

	/* Knob: a 270 degree sweep, the value arc in the accent, a pointer line on the cap. */
	.ds-knob .ds-track {
		flex: none;
		width: 8.5rem;
		aspect-ratio: 1;
		margin-inline: auto;
		border-radius: 50%;
		touch-action: none;
	}
	.ds-knob .ds-row {
		justify-content: center;
	}
	.knob {
		display: block;
		width: 100%;
		height: 100%;
	}
	.arc-bg,
	.arc-fill {
		fill: none;
		stroke-width: 7;
		stroke-linecap: round;
	}
	.arc-bg {
		stroke: var(--well);
	}
	.arc-fill {
		stroke: var(--acc);
	}
	.cap {
		transform-origin: 50px 50px;
		transform-box: view-box;
	}
	.cap circle {
		fill: var(--sf2);
		stroke: var(--ctl);
		stroke-width: 2;
	}
	.cap line {
		stroke: var(--ink);
		stroke-width: 4;
		stroke-linecap: round;
	}

	@media (prefers-reduced-motion: no-preference) {
		.ds:not(.dragging) :is(.thumb, .fill, .cap) {
			transition:
				left var(--dur-swap) var(--ease-out),
				bottom var(--dur-swap) var(--ease-out),
				width var(--dur-swap) var(--ease-out),
				height var(--dur-swap) var(--ease-out),
				transform var(--dur-swap) var(--ease-out);
		}
	}
</style>
