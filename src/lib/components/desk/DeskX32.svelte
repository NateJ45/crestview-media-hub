<script lang="ts">
	// The desk tour's sound board: four input strips and the Main strip of a Behringer X32, close
	// up, in the order the real board has them top to bottom (Select, meter, Solo, name screen,
	// Mute, fader), from the maker's manual and a photo of the board. Our own lines and the --hw
	// tokens; no logo. Strip names are jobs, never people. VOX 1 is muted (its Mute lit red).
	// Units are the viewBox's (600 by 480); desk-tour.ts places the spots as percentages of it.
	type Strip = { x: number; name: string; lcd: 1 | 2 | 3; muted?: boolean; cap: number };

	const strips: Strip[] = [
		{ x: 20, name: 'PULPIT', lcd: 1, cap: 352 },
		{ x: 116, name: 'LECTERN', lcd: 1, cap: 352 },
		{ x: 212, name: 'VOX 1', lcd: 2, muted: true, cap: 386 },
		{ x: 308, name: 'PIANO', lcd: 2, cap: 370 }
	];
	const main = { x: 470, cap: 352 };
	const W = 90;
	/** The fader scale, top to bottom, and where each mark sits. */
	const scale = [
		{ t: '10', y: 312 },
		{ t: '5', y: 332 },
		{ t: '0', y: 352 },
		{ t: '5', y: 372 },
		{ t: '10', y: 392 },
		{ t: '20', y: 412 },
		{ t: '30', y: 428 },
		{ t: '50', y: 444 },
		{ t: '∞', y: 458 }
	];
	/** Meter lamps, bottom up: lit ones show a little signal. */
	const meter = [0, 1, 2, 3, 4, 5, 6, 7];
</script>

{#snippet strip(x: number, lit: number, stereo = false)}
	<text x={x + W / 2} y="24" class="print" font-size="9">SELECT</text>
	<rect x={x + 23} y="30" width="44" height="24" rx="4" class="key" />
	{#each meter as m (m)}
		{#each stereo ? [-6, 6] : [0] as dx (dx)}
			<rect
				x={x + W / 2 - 4 + dx}
				y={124 - m * 8}
				width="8"
				height="5"
				rx="1"
				class={m >= lit ? 'led' : m >= 6 ? 'led amber' : 'led green'}
			/>
		{/each}
	{/each}
	<text x={x + 14} y="70" class="print small left" font-size="7">CLIP</text>
	<text x={x + 14} y="128" class="print small left" font-size="7">GATE</text>
	<rect x={x + 27} y="144" width="36" height="20" rx="4" class="key" />
	<text x={x + W / 2} y="178" class="print" font-size="9">SOLO</text>
{/snippet}

{#snippet fader(x: number, cap: number)}
	<rect x={x + 6} y="292" width={W - 12} height="176" rx="6" class="bed" />
	<rect x={x + W / 2 - 3} y="304" width="6" height="156" rx="3" class="slot" />
	{#each scale as s (s.y)}
		<line x1={x + 18} x2={x + 30} y1={s.y} y2={s.y} class="tick" />
		<line x1={x + W - 30} x2={x + W - 18} y1={s.y} y2={s.y} class="tick" />
		<text x={x + 14} y={s.y + 3} class="print small" font-size="7">{s.t}</text>
	{/each}
	<rect x={x + W / 2 - 20} y={cap - 13} width="40" height="26" rx="4" class="cap" />
	<line x1={x + W / 2 - 20} x2={x + W / 2 + 20} y1={cap} y2={cap} class="capline" />
{/snippet}

<svg viewBox="0 0 600 480" aria-hidden="true" class="x32">
	<rect x="1" y="1" width="598" height="478" rx="16" class="board" />

	{#each strips as s, i (s.name)}
		<rect x={s.x} y="10" width={W} height="462" rx="8" class="lane" />
		{@render strip(s.x, s.muted ? 0 : [5, 4, 3, 4][i])}
		<rect x={s.x + 8} y="190" width={W - 16} height="34" rx="3" class="lcd lcd{s.lcd}" />
		<text x={s.x + W / 2} y="212" class="lcdt" font-size="11">{s.name}</text>
		<rect x={s.x + 23} y="236" width="44" height="26" rx="4" class="key" class:mute={s.muted} />
		<text x={s.x + W / 2} y="278" class="print" font-size="9">MUTE</text>
		{@render fader(s.x, s.cap)}
	{/each}

	<!-- the gap the real board leaves before the bus faders and Main -->
	<rect x="410" y="10" width="50" height="462" rx="8" class="lane quiet" />
	<text x="435" y="240" class="print small" font-size="7">BUS</text>
	<text x="435" y="250" class="print small" font-size="7">FADERS</text>

	<rect x={main.x} y="10" width={W} height="462" rx="8" class="lane" />
	{@render strip(main.x, 5, true)}
	<rect x={main.x + 8} y="190" width={W - 16} height="34" rx="3" class="lcd lcd3" />
	<text x={main.x + W / 2} y="212" class="lcdt dark" font-size="11">MAIN LR</text>
	<rect x={main.x + 23} y="236" width="44" height="26" rx="4" class="key" />
	<text x={main.x + W / 2} y="278" class="print" font-size="9">MUTE</text>
	{@render fader(main.x, main.cap)}
	<rect x={main.x + 27} y="452" width="36" height="14" rx="2" class="tag" />
	<text x={main.x + W / 2} y="462" class="tagt" font-size="8">MAIN</text>
</svg>

<style>
	.x32 {
		display: block;
		width: 100%;
		height: 100%;
		font-family: var(--sans);
	}
	.board {
		fill: var(--hw-body);
		stroke: var(--hw-well);
		stroke-width: 2;
	}
	.lane {
		fill: var(--hw-face);
	}
	.lane.quiet {
		opacity: 0.5;
	}
	.print,
	.lcdt,
	.tagt {
		text-anchor: middle;
		font-weight: var(--w-bold);
		letter-spacing: var(--track-caps);
	}
	.print {
		fill: var(--hw-print);
	}
	.print.small {
		fill: var(--hw-dim);
	}
	.print.left {
		text-anchor: start;
	}
	.key {
		fill: var(--hw-key);
		stroke: var(--hw-well);
	}
	.key.mute {
		fill: var(--hw-red);
	}
	.led {
		fill: var(--hw-well);
	}
	.led.green {
		fill: var(--hw-green);
	}
	.led.amber {
		fill: var(--hw-amber);
	}
	.lcd1 {
		fill: var(--hw-lcd-1);
	}
	.lcd2 {
		fill: var(--hw-lcd-2);
	}
	.lcd3 {
		fill: var(--hw-lcd-3);
	}
	.lcdt {
		fill: var(--hw-ink);
	}
	.bed {
		fill: var(--hw-body);
	}
	.slot {
		fill: var(--hw-well);
	}
	.tick {
		stroke: var(--hw-dim);
	}
	.cap {
		fill: var(--hw-cap);
		stroke: var(--hw-metal-edge);
	}
	.capline {
		stroke: var(--hw-ink);
		stroke-width: 2;
	}
	.tag {
		fill: var(--hw-print);
	}
	.tagt {
		fill: var(--hw-ink);
	}
</style>
