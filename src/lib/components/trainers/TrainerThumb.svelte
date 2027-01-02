<script lang="ts">
	// The small picture of a practice screen (DESIGN.md "Trainers"): our own flat drawings, one
	// family, never a vendor screenshot or a photo of people. The colour marks the one thing you
	// would be touching. Decorative: the card carries the words.
	import type { TrainerId } from '#lib/trainers.js';

	let { id }: { id: TrainerId | 'panel' } = $props();
</script>

{#if id === 'desk'}
	<svg viewBox="0 0 160 100" aria-hidden="true" class="screen">
		<rect width="160" height="100" rx="6" class="frame" />
		<!-- eight channels: gain, EQ, a button and a fader each, the third one picked -->
		{#each [62, 54, 70, 58, 66, 76, 60, 72] as y, i (i)}
			<rect x={7 + i * 12} y="8" width="10" height="84" rx="2" class="panel" />
			<circle cx={12 + i * 12} cy="15" r="2.8" class="btn" />
			<circle cx={12 + i * 12} cy="24" r="2.8" class={i === 2 ? 'onm' : 'btn'} />
			<rect x={9 + i * 12} y="31" width="6" height="4" rx="1" class={i === 2 ? 'onm' : 'row'} />
			<rect x={11.25 + i * 12} y="42" width="1.5" height="45" rx="0.75" class="frame" />
			<rect x={8.5 + i * 12} {y} width="7" height="6" rx="1.5" class="ink" />
		{/each}
		<!-- the screen with its meters, then the main faders -->
		<rect x="106" y="8" width="47" height="32" rx="3" class="out" />
		{#each [10, 16, 13, 20, 8, 17, 12] as h, i (i)}
			<rect x={110 + i * 5.8} y={36 - h} width="3.6" height={h} rx="0.8" class="meter" />
		{/each}
		<rect x="106" y="45" width="47" height="47" rx="3" class="panel" />
		{#each [62, 72, 66, 56] as y, i (i)}
			<rect x={113.25 + i * 11} y="50" width="1.5" height="37" rx="0.75" class="frame" />
			<rect x={110 + i * 11} {y} width="8" height="6" rx="1.5" class={i === 3 ? 'onm' : 'ink'} />
		{/each}
	</svg>
{:else if id === 'panel'}
	<svg viewBox="0 0 160 100" aria-hidden="true" class="screen">
		<rect width="160" height="100" rx="6" class="frame" />
		<!-- program over preview, one of each lit -->
		<rect x="7" y="8" width="66" height="38" rx="3" class="panel" />
		{#each [0, 1] as r (r)}
			{#each [0, 1, 2, 3] as c (c)}
				<rect
					x={11 + c * 15.3}
					y={12 + r * 16}
					width="12"
					height="13"
					rx="2"
					class={r === 1 && c === 2 ? 'ons' : r === 0 && c === 0 ? 'ink' : 'btn'}
				/>
			{/each}
		{/each}
		<!-- cut and auto -->
		<rect x="78" y="8" width="30" height="38" rx="3" class="panel" />
		<rect x="82" y="12" width="22" height="13" rx="2" class="btn" />
		<rect x="82" y="28" width="22" height="13" rx="2" class="btn" />
		<!-- the audio levels -->
		<rect x="113" y="8" width="40" height="52" rx="3" class="panel" />
		{#each [30, 22, 36, 27] as y, i (i)}
			<rect x={118.25 + i * 9.5} y="13" width="1.5" height="42" rx="0.75" class="frame" />
			<rect x={115.5 + i * 9.5} {y} width="7" height="5.5" rx="1.4" class="ink" />
		{/each}
		<!-- the status display, record and stream, the sockets -->
		<rect x="7" y="51" width="66" height="41" rx="3" class="out" />
		<rect x="13" y="59" width="42" height="4" rx="1.5" class="ink2" />
		<rect x="13" y="69" width="28" height="4" rx="1.5" class="meter" />
		<rect x="13" y="79" width="35" height="4" rx="1.5" class="btn" />
		<rect x="78" y="51" width="30" height="41" rx="3" class="panel" />
		<circle cx="93" cy="62" r="6" class="btn" />
		<circle cx="93" cy="81" r="6" class="btn" />
		<rect x="113" y="65" width="40" height="27" rx="3" class="panel" />
		{#each [0, 1, 2] as i (i)}
			<rect x={117.5 + i * 11.5} y="74" width="8.5" height="9" rx="1.5" class="frame" />
		{/each}
	</svg>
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
	.onm {
		fill: var(--soundsolid, var(--sound));
	}
</style>
