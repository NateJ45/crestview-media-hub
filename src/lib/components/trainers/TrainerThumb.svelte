<script lang="ts">
	// The small picture of a trainer's practice screen for the Academy cards (DESIGN.md
	// "Trainers"): our own flat drawing, never a vendor screenshot or a photo of people. The desk
	// uses its render (TrainerCard); this draws the slides and stream screens, and the desk's
	// flat drawing when the render is not there. Decorative: the card carries the words.
	import DeskSketch from '#lib/components/desk/DeskSketch.svelte';
	import type { TrainerId } from '#lib/trainers.js';

	let { id }: { id: TrainerId } = $props();
</script>

{#if id === 'desk'}
	<span class="sketch"><DeskSketch /></span>
{:else if id === 'slides'}
	<svg viewBox="0 0 160 100" aria-hidden="true" class="screen">
		<rect width="160" height="100" rx="6" class="frame" />
		<!-- playlist -->
		<rect x="6" y="8" width="34" height="84" rx="3" class="panel" />
		{#each [0, 1, 2, 3, 4, 5] as i (i)}
			<rect x="10" y={13 + i * 13} width="26" height="8" rx="2" class={i === 1 ? 'on' : 'row'} />
		{/each}
		<!-- slide grid -->
		{#each [0, 1, 2] as c (c)}
			{#each [0, 1] as r (r)}
				<rect
					x={46 + c * 24}
					y={8 + r * 26}
					width="21"
					height="20"
					rx="2"
					class={c === 1 && r === 0 ? 'live' : 'slide'}
				/>
				<rect x={49 + c * 24} y={14 + r * 26} width="15" height="2.5" rx="1" class="ink" />
				<rect x={51 + c * 24} y={19 + r * 26} width="11" height="2.5" rx="1" class="ink" />
			{/each}
		{/each}
		<!-- next up and live -->
		<rect x="46" y="62" width="40" height="30" rx="3" class="slide" />
		<rect x="92" y="58" width="62" height="34" rx="3" class="out" />
		<rect x="100" y="68" width="46" height="4" rx="1.5" class="ink2" />
		<rect x="106" y="76" width="34" height="4" rx="1.5" class="ink2" />
		<rect x="122" y="8" width="32" height="10" rx="2" class="btn" />
		<rect x="122" y="22" width="32" height="10" rx="2" class="btn" />
	</svg>
{:else}
	<svg viewBox="0 0 160 100" aria-hidden="true" class="screen">
		<rect width="160" height="100" rx="6" class="frame" />
		<!-- scenes -->
		<rect x="6" y="8" width="34" height="84" rx="3" class="panel" />
		{#each [0, 1, 2, 3, 4, 5] as i (i)}
			<rect x="10" y={13 + i * 13} width="26" height="8" rx="2" class={i === 2 ? 'ons' : 'row'} />
		{/each}
		<!-- preview and program: the church front, drawn -->
		{#each [46, 103] as x (x)}
			<rect {x} y="8" width="51" height="34" rx="2" class="sky" />
			<path d="M{x} 34 H{x + 51} V42 H{x} Z" class="floor" />
			<path d="M{x + 16} 34 V20 Q{x + 25.5} 11 {x + 35} 20 V34" class="arch" />
			<rect x={x + 21} y="27" width="9" height="7" rx="1" class="wood" />
			<circle cx={x + 25.5} cy="24" r="2.4" class="head" />
		{/each}
		<!-- meter, transition, live state -->
		<rect x="46" y="50" width="108" height="6" rx="3" class="row" />
		<rect x="46" y="50" width="68" height="6" rx="3" class="meter" />
		<rect x="46" y="64" width="51" height="12" rx="3" class="btn" />
		<rect x="103" y="64" width="51" height="12" rx="3" class="btn" />
		<rect x="46" y="82" width="36" height="10" rx="3" class="out" />
	</svg>
{/if}

<style>
	.sketch,
	.screen {
		/* The pretend picture keeps its own palette; the hub tokens do not apply to it. */
		--frame-fill: #16212d;
		--panel-fill: #223142;
		--row-fill: #34485c;
		--slide-fill: #2c3e60;
		--live-line: #f2c94c;
		--out-fill: #1d3557;
		--ink2-fill: #e8e4da;
		--btn-fill: #3a4f66;
		--sky-fill: #2b3a4a;
		--floor-fill: #4a3d30;
		--arch-line: #8aa0b4;
		--wood-fill: #8a6a48;
		--head-fill: #d9b896;
		--meter-fill: #7fa6c4;
		display: block;
		width: 100%;
		height: 100%;
	}
	.sketch {
		padding: var(--s-2);
		box-sizing: border-box;
	}
	/* A monitor: the same colours in both themes, the job colour as the one accent. */
	.frame {
		fill: var(--frame-fill);
	}
	.panel {
		fill: var(--panel-fill);
	}
	.row {
		fill: var(--row-fill);
	}
	.on {
		fill: var(--ppsolid);
	}
	.slide {
		fill: var(--slide-fill);
	}
	.live {
		fill: var(--slide-fill);
		stroke: var(--live-line);
		stroke-width: 1.5;
	}
	.out {
		fill: var(--out-fill);
	}
	.ink,
	.ink2 {
		fill: var(--ink2-fill);
	}
	.btn {
		fill: var(--btn-fill);
	}
	.sky {
		fill: var(--sky-fill);
	}
	.floor {
		fill: var(--floor-fill);
	}
	.arch {
		fill: none;
		stroke: var(--arch-line);
		stroke-width: 1.2;
	}
	.wood {
		fill: var(--wood-fill);
	}
	.head {
		fill: var(--head-fill);
	}
	.meter {
		fill: var(--meter-fill);
	}
	.ons {
		fill: var(--streamsolid, var(--stream));
	}
</style>
