<script lang="ts">
	// The desk tour's video switcher: an ATEM SDI Pro ISO front panel, drawn button for button
	// from the layout in the maker's manual ("Additional Features on ISO Models"), in our own
	// lines and the --hw tokens. No logo. Input 1 is lit red (on the stream) and input 3 green
	// (lined up next), as the panel shows them in program and preview mode. Units are the
	// viewBox's (1000 by 440); desk-tour.ts places the numbered spots as percentages of it.
	type Key = { x: number; y: number; t?: string; w?: number; lit?: 'red' | 'green' | 'amber' };

	const pair = (x: number, y: number, a: string, b: string): Key[] => [
		{ x, y, t: a },
		{ x: x + 62, y, t: b }
	];
	const mic = (x: number): Key[] => [...pair(x, 82, 'ON', 'OFF'), ...pair(x, 124, '▲', '▼')];
	const input = (x: number): Key[] => [
		...pair(x, 186, 'AFV', 'RESET'),
		...pair(x, 226, 'ON', 'OFF'),
		...pair(x, 266, '▲', '▼')
	];
	const cols = [16, 138, 262, 384];

	const keys: Key[] = [
		...mic(16),
		...mic(138),
		...cols.flatMap(input),
		// picture in picture
		{ x: 546, y: 82, t: '◧' },
		{ x: 600, y: 82, t: '◨' },
		{ x: 656, y: 82, t: 'ON' },
		{ x: 546, y: 122, t: '⬓' },
		{ x: 600, y: 122, t: '⬒' },
		{ x: 656, y: 122, t: 'OFF' },
		// key, record, stream
		{ x: 778, y: 82, t: 'ON' },
		{ x: 778, y: 124, t: 'OFF' },
		{ x: 846, y: 82, t: 'REC' },
		{ x: 846, y: 124, t: 'STOP' },
		{ x: 902, y: 82, t: 'ON AIR', lit: 'red' },
		{ x: 902, y: 124, t: 'OFF' },
		// duration
		{ x: 600, y: 226, t: '0.5' },
		{ x: 656, y: 226, t: '1.0', lit: 'amber' },
		{ x: 600, y: 266, t: '1.5' },
		{ x: 656, y: 266, t: '2.0' },
		// effect
		{ x: 724, y: 182, t: '▮▯', w: 48 },
		{ x: 780, y: 182, t: '▬', w: 48 },
		{ x: 724, y: 226, t: '➜▮', w: 48 },
		{ x: 780, y: 226, t: '➜▯', w: 48 },
		{ x: 724, y: 266, t: 'MIX', w: 48, lit: 'amber' },
		{ x: 780, y: 266, t: 'DIP', w: 48 },
		// video out
		{ x: 846, y: 182, t: '1' },
		{ x: 902, y: 182, t: '2' },
		{ x: 846, y: 226, t: '3' },
		{ x: 902, y: 226, t: '4' },
		{ x: 846, y: 266, t: 'M/V' },
		{ x: 902, y: 266, t: 'PGM', lit: 'amber' }
	];

	const labels = [
		{ x: 60, y: 172, t: 'MIC 1' },
		{ x: 182, y: 172, t: 'MIC 2' },
		{ x: 622, y: 170, t: 'PICTURE IN PICTURE' },
		{ x: 800, y: 170, t: 'KEY' },
		{ x: 868, y: 170, t: 'RECORD' },
		{ x: 924, y: 170, t: 'STREAM' },
		{ x: 650, y: 312, t: 'DURATION' },
		{ x: 776, y: 312, t: 'EFFECT' },
		{ x: 902, y: 312, t: 'VIDEO OUT' }
	];

	const big: Key[] = [
		{ x: 16, y: 322, t: '1', lit: 'red' },
		{ x: 138, y: 322, t: '2' },
		{ x: 262, y: 322, t: '3', lit: 'green' },
		{ x: 384, y: 322, t: '4' },
		{ x: 600, y: 322, t: 'CUT' },
		{ x: 724, y: 322, t: 'AUTO' },
		{ x: 846, y: 322, t: 'FTB' }
	];
</script>

<svg viewBox="0 0 1000 440" aria-hidden="true" class="atem">
	<rect x="3" y="3" width="994" height="434" rx="30" class="case" />
	<rect x="5" y="6" width="990" height="429" rx="28" class="sheen" />

	{#each keys as k, i (i)}
		<rect x={k.x} y={k.y} width={k.w ?? 44} height="32" rx="7" class="key {k.lit ?? ''}" />
		<text
			x={k.x + (k.w ?? 44) / 2}
			y={k.y + 20}
			class="kt {k.lit ?? ''}"
			font-size={k.t && k.t.length > 3 ? 8 : 10}
		>
			{k.t}
		</text>
	{/each}

	{#each labels as l (l.t)}
		<text x={l.x} y={l.y} class="label" font-size="9">{l.t}</text>
	{/each}

	<!-- still and black, the two pills beside the inputs -->
	<rect x="498" y="328" width="44" height="22" rx="11" class="pill" />
	<text x="520" y="342" class="pt" font-size="7">STILL</text>
	<rect x="498" y="360" width="44" height="22" rx="11" class="pill" />
	<text x="520" y="374" class="pt" font-size="7">BLACK</text>

	<!-- the disk lamp over Record -->
	<circle cx="852" cy="68" r="3" class="lamp" />
	<text x="860" y="71" class="label left" font-size="8">DISK</text>

	{#each big as b (b.t)}
		<rect x={b.x} y={b.y} width="96" height="64" rx="12" class="big {b.lit ?? ''}" />
		<text x={b.x + 48} y={b.y + 38} class="bt {b.lit ?? ''}" font-size="17">{b.t}</text>
	{/each}
</svg>

<style>
	.atem {
		display: block;
		width: 100%;
		height: 100%;
		font-family: var(--sans);
	}
	.case {
		fill: var(--hw-metal);
		stroke: var(--hw-metal-edge);
		stroke-width: 2;
	}
	.sheen {
		fill: none;
		stroke: var(--hw-white);
		stroke-opacity: 0.6;
		stroke-width: 2;
	}
	.key {
		fill: var(--hw-body);
		stroke: var(--hw-well);
	}
	.key.red {
		fill: var(--hw-red);
	}
	.key.amber {
		fill: var(--hw-amber);
	}
	.kt,
	.bt,
	.pt,
	.label {
		text-anchor: middle;
		font-weight: var(--w-bold);
	}
	.kt {
		fill: var(--hw-print);
	}
	.kt.red {
		fill: var(--hw-white);
	}
	.kt.amber {
		fill: var(--hw-ink);
	}
	.label {
		fill: var(--hw-ink);
		letter-spacing: var(--track-caps);
	}
	.label.left {
		text-anchor: start;
	}
	.pill {
		fill: var(--hw-cap);
		stroke: var(--hw-ink);
	}
	.pt {
		fill: var(--hw-ink);
	}
	.lamp {
		fill: var(--hw-well);
	}
	.big {
		fill: var(--hw-cap);
		stroke: var(--hw-metal-edge);
		stroke-width: 2;
	}
	.big.red {
		fill: var(--hw-red);
		stroke: none;
	}
	.big.green {
		fill: var(--hw-green);
		stroke: none;
	}
	.bt {
		fill: var(--hw-ink);
		font-weight: var(--w-semi);
	}
	.bt.red,
	.bt.green {
		fill: var(--hw-white);
	}
</style>
