<script lang="ts">
	// A drawn 16:9 frame for the creative drills (viewBox 160 by 90): generic figures only, no
	// photo and nobody real. `size` scales the figures, `subject` picks what is drawn, `tilt`
	// leans the horizon, `blur` softens it and `dark` underexposes it. A picture in a dark well,
	// the same in both themes.
	import type { Shot } from '#lib/practice/questions.js';

	let { shot }: { shot: Shot } = $props();

	const uid = $props.id();
	const k = $derived({ wide: 0.7, mid: 1, close: 1.5, detail: 2.1 }[shot.size]);
	const face = $derived(
		shot.size === 'close' && ['speaker', 'singers', 'child'].includes(shot.subject)
	);
	const lean = $derived(shot.tilt ?? 0);
	const heads = [
		[22, 52],
		[44, 56],
		[66, 52],
		[88, 56],
		[110, 52],
		[132, 56],
		[33, 70],
		[55, 74],
		[77, 70],
		[99, 74],
		[121, 70]
	];
	const seats = [18, 42, 66, 90, 114, 138];
</script>

<svg
	class="shot"
	viewBox="0 0 160 90"
	role="img"
	aria-label={shot.alt}
	preserveAspectRatio="xMidYMid slice"
>
	<defs>
		<filter id="{uid}-b" x="-20%" y="-20%" width="140%" height="140%">
			<feGaussianBlur stdDeviation="2.6" />
		</filter>
	</defs>
	<g
		filter={shot.blur ? `url(#${uid}-b)` : undefined}
		transform="rotate({lean} 80 45) translate(80 45) scale({lean ? 1.2 : 1}) translate(-80 -45)"
	>
		<rect x="-40" y="-40" width="240" height="170" class="wall" />
		<rect x="-40" y="62" width="240" height="70" class="floor" />
		<line x1="-40" y1="62" x2="200" y2="62" class="horizon" />

		{#if face}
			<g class="person">
				{#if shot.subject === 'singers'}
					<rect x="14" y="62" width="50" height="40" rx="16" />
					<circle cx="39" cy="40" r="22" class="head" />
					<ellipse cx="39" cy="53" rx="6" ry="3.5" class="mouth" />
					<circle cx="31" cy="36" r="2.4" class="eye" />
					<circle cx="47" cy="36" r="2.4" class="eye" />
					<rect x="98" y="62" width="48" height="40" rx="16" />
					<circle cx="122" cy="42" r="19" class="head" />
					<circle cx="115" cy="39" r="2.2" class="eye" />
					<circle cx="129" cy="39" r="2.2" class="eye" />
					<ellipse cx="122" cy="51" rx="5" ry="3" class="mouth" />
				{:else}
					<rect x="38" y="66" width="84" height="40" rx="26" />
					<circle cx="80" cy="42" r={shot.subject === 'child' ? 24 : 28} class="head" />
					<circle cx="70" cy="38" r="2.8" class="eye" />
					<circle cx="90" cy="38" r="2.8" class="eye" />
					<path d="M 70 54 q 10 8 20 0" class="smile" />
				{/if}
			</g>
		{:else}
			<g transform="translate(80 62) scale({k}) translate(-80 -62)">
				{#if shot.subject === 'speaker'}
					<g class="person">
						<rect x="68" y="36" width="24" height="30" rx="10" />
						<circle cx="80" cy="30" r="7" class="head" />
					</g>
					<rect x="62" y="48" width="36" height="18" rx="2" class="prop" />
				{:else if shot.subject === 'band'}
					<g class="person">
						<circle cx="40" cy="38" r="5.5" class="head" />
						<rect x="32" y="43" width="16" height="22" rx="7" />
						<circle cx="80" cy="36" r="5.5" class="head" />
						<rect x="72" y="41" width="16" height="24" rx="7" />
						<circle cx="120" cy="38" r="5.5" class="head" />
						<rect x="112" y="43" width="16" height="22" rx="7" />
					</g>
					<rect x="26" y="52" width="26" height="4" rx="2" class="prop" />
					<rect x="108" y="50" width="6" height="16" rx="1" class="prop" />
					<circle cx="94" cy="58" r="6" class="prop" />
					<rect x="66" y="58" width="28" height="6" rx="2" class="prop" />
				{:else if shot.subject === 'room'}
					<g class="person">
						{#each heads as [x, y] (`${x}-${y}`)}
							<circle cx={x} cy={y} r="6" class="back" />
							<rect x={x - 9} y={y + 5} width="18" height="16" rx="7" />
						{/each}
					</g>
				{:else if shot.subject === 'singers'}
					<g class="person">
						{#each [48, 68, 92, 112] as x (x)}
							<circle cx={x} cy="36" r="5.5" class="head" />
							<rect x={x - 8} y="41" width="16" height="24" rx="7" />
							<ellipse cx={x} cy="38" rx="1.8" ry="1.3" class="mouth" />
						{/each}
					</g>
				{:else if shot.subject === 'hands'}
					<g class="person">
						<rect x="34" y="52" width="38" height="10" rx="5" class="hand" />
						<rect x="88" y="52" width="38" height="10" rx="5" class="hand" />
					</g>
					<ellipse cx="80" cy="50" rx="24" ry="7" class="bread" />
					<path d="M 66 48 q 6 -3 12 0 M 82 48 q 6 -3 12 0" class="score" />
				{:else if shot.subject === 'title'}
					<rect x="30" y="20" width="100" height="50" rx="3" class="card" />
					<rect x="44" y="34" width="72" height="7" rx="2" class="bar" />
					<rect x="56" y="50" width="48" height="5" rx="2" class="bar" />
				{:else if shot.subject === 'empty'}
					{#each seats as x (x)}
						<rect {x} y="48" width="20" height="9" rx="2" class="seat" />
						<rect {x} y="40" width="20" height="9" rx="2" class="seatback" />
						<rect x={x + 6} y="66" width="20" height="9" rx="2" class="seat" />
						<rect x={x + 6} y="58" width="20" height="9" rx="2" class="seatback" />
					{/each}
				{:else}
					<g class="person">
						<circle cx="80" cy="42" r="6" class="head" />
						<rect x="73" y="47" width="14" height="19" rx="6" />
						<circle cx="78" cy="41" r="0.9" class="eye" />
						<circle cx="82" cy="41" r="0.9" class="eye" />
					</g>
				{/if}
			</g>
		{/if}
	</g>
	{#if shot.dark}<rect width="160" height="90" class="dim" />{/if}
</svg>

<style>
	.shot {
		display: block;
		width: 100%;
		aspect-ratio: 16 / 9;
		border: 1px solid var(--ln, #3a4152);
		border-radius: var(--r-md, 10px);
		background: #1d2230;
	}
	.wall {
		fill: #2b3347;
	}
	.floor {
		fill: #5a4636;
	}
	.horizon {
		stroke: #c9a66b;
		stroke-width: 0.8;
	}
	.person rect {
		fill: #6aa4e0;
	}
	.person .head,
	.person .hand {
		fill: #e8c3a0;
	}
	.person .back {
		fill: #c99f7e;
	}
	.person .eye {
		fill: #1d1a18;
	}
	.person .mouth {
		fill: #7a3b34;
	}
	.person .smile {
		fill: none;
		stroke: #7a3b34;
		stroke-width: 2;
		stroke-linecap: round;
	}
	.prop {
		fill: #3c4763;
	}
	.bread {
		fill: #d9a860;
	}
	.score {
		fill: none;
		stroke: #a77a3a;
		stroke-width: 1.2;
		stroke-linecap: round;
	}
	.card {
		fill: #3c4763;
		stroke: #6a7aa0;
		stroke-width: 0.8;
	}
	.bar {
		fill: #e6e9f2;
	}
	.seat {
		fill: #4a5675;
	}
	.seatback {
		fill: #3c4763;
	}
	.dim {
		fill: #05070c;
		opacity: 0.62;
	}
</style>
