<script lang="ts">
	// One picture in the stream trainer (DESIGN.md "Stream trainer"): our own flat drawing of a
	// church front as a stand-in camera view, never footage or a photo of people. A frozen or
	// missing picture also says so in words on the picture.
	import Icon from '../Icon.svelte';
	import { sceneById, type PictureState, type SceneId } from '#lib/content/stream-trainer.js';

	let {
		scene,
		picture = 'good',
		closing = false,
		cleared = false
	}: { scene: SceneId; picture?: PictureState; closing?: boolean; cleared?: boolean } = $props();

	const info = $derived(sceneById(scene)!);
	// Gradient ids per picture: the preview and program show two at once.
	const uid = $props.id();
	const alt = $derived(
		picture === 'black'
			? 'No picture: the screen is black.'
			: picture === 'frozen'
				? `${info.alt} The picture has stopped moving.`
				: cleared && scene === 'slides'
					? 'The soft background, with the words cleared.'
					: closing && scene === 'holding'
						? 'A plain card that thanks people for joining.'
						: info.alt
	);
</script>

<figure class="scene" class:frozen={picture === 'frozen'}>
	<svg viewBox="0 0 160 90" role="img" aria-label={alt}>
		<defs>
			<radialGradient id="{uid}-v" cx="50%" cy="48%" r="72%">
				<stop offset="62%" stop-color="#000" stop-opacity="0" />
				<stop offset="100%" stop-color="#000" stop-opacity="0.5" />
			</radialGradient>
			<linearGradient id="{uid}-w" x1="0" y1="0" x2="0" y2="1">
				<stop offset="0" class="wall-top" />
				<stop offset="1" class="wall-low" />
			</linearGradient>
		</defs>
		<rect width="160" height="90" class="bg" />
		{#if picture === 'black'}
			<rect width="160" height="90" class="black" />
		{:else if scene === 'holding'}
			<rect width="160" height="90" fill="url(#{uid}-w)" />
			<rect x="34" y="26" width="92" height="38" rx="4" class="card" />
			<path d="M46 34 V56" class="rule" />
			<text x="84" y="43" class="t1">{closing ? 'Thank you' : 'Starting soon'}</text>
			<text x="84" y="55" class="t2">{closing ? 'for joining us' : 'Morning worship'}</text>
		{:else if scene === 'slides'}
			<rect width="160" height="90" class="wash" />
			<path d="M0 90 L160 40 V90 Z" class="wash2" />
			{#if !cleared}
				<rect x="22" y="22" width="116" height="7" rx="2" class="line" />
				<rect x="30" y="36" width="100" height="7" rx="2" class="line" />
				<rect x="40" y="50" width="80" height="7" rx="2" class="line" />
				<rect x="56" y="70" width="48" height="4" rx="2" class="soft" />
			{/if}
		{:else if scene === 'wide'}
			<!-- The whole front: window and cross, pulpit left, table, choir right, pews. -->
			<rect width="160" height="62" fill="url(#{uid}-w)" />
			<path d="M66 50 V22 Q80 6 94 22 V50 Z" class="glass" />
			<path d="M80 9 V50 M66 30 H94" class="lead" />
			<path d="M0 62 H160 V90 H0 Z" class="floor" />
			<path d="M0 62 H160" class="step" />
			<path d="M16 62 V46 H40 V62 Z" class="wood" />
			<circle cx="28" cy="40" r="3.6" class="skin" />
			<path d="M22 47 Q28 42 34 47 Z" class="robe" />
			<rect x="60" y="52" width="40" height="10" rx="1" class="wood" />
			<path d="M64 52 H96 V58 H64 Z" class="cloth" />
			<path d="M72 52 V47 M88 52 V47" class="candle" />
			{#each [0, 1] as r (r)}
				{#each [0, 1, 2, 3, 4] as c (c)}
					{@const x = 112 + c * 9 + r * 4}
					{@const y = 44 + r * 8}
					<circle cx={x} cy={y} r="2.8" class="skin" />
					<path d="M{x - 3.5} {y + 6} Q{x} {y + 2} {x + 3.5} {y + 6} Z" class="robe" />
				{/each}
			{/each}
			{#each [0, 1] as r (r)}
				<rect x={4 + r * 6} y={74 + r * 9} width={64 - r * 4} height="7" rx="3" class="pew" />
				<rect x={92 - r * 2} y={74 + r * 9} width={64 - r * 4} height="7" rx="3" class="pew" />
			{/each}
		{:else if scene === 'pulpit'}
			<!-- Closer on the pulpit: the speaker, the fall with a cross, the microphone. -->
			<rect width="160" height="62" fill="url(#{uid}-w)" />
			<path d="M104 62 V20 Q122 2 140 20 V62 Z" class="glass" />
			<path d="M122 5 V62 M104 34 H140" class="lead" />
			<path d="M0 62 H160 V90 H0 Z" class="floor" />
			<circle cx="80" cy="26" r="10" class="skin" />
			<path d="M70 24 Q70 14 80 14 Q90 14 90 24 Q86 18 80 18 Q74 18 70 24 Z" class="hair" />
			<path d="M58 66 Q60 40 80 38 Q100 40 102 66 Z" class="robe" />
			<path d="M75 40 L72 66 M85 40 L88 66" class="stole" />
			<path d="M44 52 H116 L110 90 H50 Z" class="wood" />
			<path d="M44 52 H116" class="lip" />
			<rect x="68" y="56" width="24" height="22" rx="1" class="fall" />
			<path d="M80 60 V74 M75 65 H85" class="cross" />
			<path d="M98 52 Q98 44 90 40" class="mic" />
		{:else if scene === 'choir'}
			<!-- The choir on three risers, robes and stoles, folders in hand. -->
			<rect width="160" height="62" fill="url(#{uid}-w)" />
			<path d="M10 30 V12 Q20 3 30 12 V30 Z M130 30 V12 Q140 3 150 12 V30 Z" class="glass" />
			{#each [0, 1, 2] as r (r)}
				<rect x="0" y={46 + r * 14} width="160" height="14" class="riser riser-{r}" />
			{/each}
			{#each [0, 1, 2] as r (r)}
				{#each [0, 1, 2, 3, 4, 5, 6] as c (c)}
					{@const x = 16 + c * 21 + (r % 2) * 10}
					{@const y = 32 + r * 14}
					<circle cx={x} cy={y} r="5" class="skin" />
					<path d="M{x - 8} {y + 14} Q{x} {y + 3} {x + 8} {y + 14} Z" class="robe" />
					<path
						d="M{x - 2} {y + 6} L{x - 3} {y + 13} M{x + 2} {y + 6} L{x + 3} {y + 13}"
						class="stole"
					/>
					<rect x={x - 4} y={y + 8} width="8" height="4" rx="0.8" class="folder" />
				{/each}
			{/each}
		{:else if scene === 'font'}
			<!-- The font close up: the bowl on its pedestal, water, and the candle beside it. -->
			<rect width="160" height="62" fill="url(#{uid}-w)" />
			<path d="M20 62 V24 Q34 8 48 24 V62 Z" class="glass" />
			<path d="M0 62 H160 V90 H0 Z" class="floor" />
			<path d="M50 30 H110 L104 44 Q80 52 56 44 Z" class="stone" />
			<path d="M50 30 H110" class="lip" />
			<path d="M58 32 Q80 37 102 32" class="water" />
			<path d="M70 48 H90 L86 70 H74 Z" class="stone2" />
			<rect x="62" y="70" width="36" height="6" rx="1" class="stone" />
			<path d="M128 76 V40 M120 76 H136" class="stand" />
			<rect x="124" y="28" width="8" height="14" rx="1" class="cloth" />
			<path d="M128 28 Q126 24 128 20 Q130 24 128 28 Z" class="flame" />
		{/if}
		{#if picture !== 'black'}
			<!-- The camera: a soft vignette and thin safe-frame corners, the same on every view. -->
			<rect width="160" height="90" fill="url(#{uid}-v)" />
			<path d="M8 14 V8 H14 M146 8 H152 V14 M152 76 V82 H146 M14 82 H8 V76" class="safe" />
		{/if}
	</svg>
	{#if picture === 'frozen'}
		<figcaption class="flag"><Icon name="pause" size={14} /> Picture frozen</figcaption>
	{:else if picture === 'black'}
		<figcaption class="flag"><Icon name="alert" size={14} /> No picture</figcaption>
	{/if}
</figure>

<style>
	/* A drawn stand-in for a camera picture: the same colours in both themes, like a monitor.
	   Every view shares these scene tokens, one line weight and one horizon (the floor at 62). */
	.scene {
		/* The pretend picture keeps its own palette; the hub tokens do not apply to it. */
		--scene-bg: #0d1620;
		--lip-line: #c9b79a;
		--riser-1-fill: #5d4630;
		--fall-fill: #6e2f4f;
		--mic-line: #1b2430;
		--water-line: #8fc4e8;
		--flame-fill: #f2c94c;
		--card-fill: #f4f1ea;
		--wash-fill: #3b3f7a;
		--wash2-fill: #4a4f8f;
		--soft-fill: #8a94b8;
		--sc-wall-top: #3a4a5c;
		--sc-wall-low: #2a3746;
		--sc-floor: #4a3d30;
		--sc-wood: #8a6a48;
		--sc-wood-dark: #6b5136;
		--sc-cloth: #e6e0d2;
		--sc-robe: #34508e;
		--sc-stole: #e9dfc4;
		--sc-skin: #d9b896;
		--sc-hair: #4a3628;
		--sc-glass: #5f7f9e;
		--sc-lead: #2a3746;
		--sc-stone: #a9adb1;
		--sc-stone2: #8f9499;
		--sc-gold: #e0b453;
		--sc-line: 1.2;
		position: relative;
		margin: 0;
		aspect-ratio: 16 / 9;
		border-radius: var(--r-sm);
		overflow: hidden;
		background: var(--scene-bg);
	}
	svg {
		display: block;
		width: 100%;
		height: 100%;
	}
	.bg {
		fill: var(--sc-wall-low);
	}
	.wall-top {
		stop-color: var(--sc-wall-top);
	}
	.wall-low {
		stop-color: var(--sc-wall-low);
	}
	.black {
		fill: var(--black);
	}
	.floor {
		fill: var(--sc-floor);
	}
	.step,
	.lip {
		fill: none;
		stroke: var(--lip-line);
		stroke-width: var(--sc-line);
		stroke-opacity: 0.6;
	}
	.glass {
		fill: var(--sc-glass);
		opacity: 0.75;
	}
	.lead {
		fill: none;
		stroke: var(--sc-lead);
		stroke-width: var(--sc-line);
	}
	.cross,
	.stand {
		fill: none;
		stroke: var(--sc-gold);
		stroke-width: calc(var(--sc-line) * 1.5);
		stroke-linecap: round;
	}
	.wood {
		fill: var(--sc-wood);
	}
	.pew,
	.riser {
		fill: var(--sc-wood-dark);
	}
	.riser-1 {
		fill: var(--riser-1-fill);
	}
	.riser-2 {
		fill: var(--sc-floor);
	}
	.cloth {
		fill: var(--sc-cloth);
	}
	.fall {
		fill: var(--fall-fill);
	}
	.candle {
		fill: none;
		stroke: var(--sc-cloth);
		stroke-width: calc(var(--sc-line) * 1.5);
	}
	.robe {
		fill: var(--sc-robe);
	}
	.stole {
		fill: none;
		stroke: var(--sc-stole);
		stroke-width: var(--sc-line);
	}
	.skin {
		fill: var(--sc-skin);
	}
	.hair {
		fill: var(--sc-hair);
	}
	.mic {
		fill: none;
		stroke: var(--mic-line);
		stroke-width: var(--sc-line);
		stroke-linecap: round;
	}
	.folder {
		fill: var(--mic-line);
	}
	.stone {
		fill: var(--sc-stone);
	}
	.stone2 {
		fill: var(--sc-stone2);
	}
	.water {
		fill: none;
		stroke: var(--water-line);
		stroke-width: calc(var(--sc-line) * 1.5);
		stroke-linecap: round;
	}
	.flame {
		fill: var(--flame-fill);
	}
	.safe {
		fill: none;
		stroke: var(--white);
		stroke-opacity: 0.45;
		stroke-width: var(--sc-line);
	}
	.card {
		fill: var(--card-fill);
	}
	.rule {
		stroke: var(--sc-gold);
		stroke-width: 2;
	}
	.t1,
	.t2 {
		text-anchor: middle;
		fill: var(--mic-line);
		font-family: inherit;
	}
	.t1 {
		font-size: 9px; /* raw-ok: text on the pretend screen, drawn to the picture */
		font-weight: var(--w-bold);
	}
	.t2 {
		font-size: 6px; /* raw-ok: text on the pretend screen, drawn to the picture */
	}
	.line {
		fill: var(--card-fill);
	}
	.wash {
		fill: var(--wash-fill);
	}
	.wash2 {
		fill: var(--wash2-fill);
	}
	.soft {
		fill: var(--soft-fill);
	}
	.frozen svg {
		filter: grayscale(0.6) brightness(0.8);
	}
	.flag {
		position: absolute;
		left: var(--s-1h);
		bottom: var(--s-1h);
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		padding: var(--s-h) var(--s-2);
		border-radius: var(--r-hair);
		background: color-mix(in srgb, var(--black) 80%, transparent);
		color: var(--white);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
	}
</style>
