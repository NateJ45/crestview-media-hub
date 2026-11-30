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
		<rect width="160" height="90" class="bg" />
		{#if picture === 'black'}
			<rect width="160" height="90" class="black" />
		{:else if scene === 'holding'}
			<rect x="34" y="26" width="92" height="38" rx="4" class="card" />
			<text x="80" y="43" class="t1">{closing ? 'Thank you' : 'Starting soon'}</text>
			<text x="80" y="55" class="t2">{closing ? 'for joining us' : 'Morning worship'}</text>
		{:else if scene === 'slides'}
			<rect width="160" height="90" class="wash" />
			{#if !cleared}
				<rect x="22" y="24" width="116" height="7" rx="2" class="line" />
				<rect x="30" y="38" width="100" height="7" rx="2" class="line" />
				<rect x="40" y="52" width="80" height="7" rx="2" class="line" />
				<rect x="56" y="70" width="48" height="4" rx="2" class="soft" />
			{/if}
		{:else if scene === 'wide'}
			<path d="M0 66 H160 V90 H0 Z" class="floor" />
			<path d="M50 66 V30 Q80 8 110 30 V66" class="arch" />
			<rect x="18" y="44" width="20" height="22" rx="2" class="wood" />
			<circle cx="28" cy="38" r="4" class="person" />
			<rect x="66" y="52" width="28" height="14" rx="1" class="wood" />
			<rect x="72" y="47" width="16" height="5" class="cloth" />
			{#each [0, 1, 2] as r (r)}
				{#each [0, 1, 2, 3] as c (c)}
					<circle cx={118 + c * 9 + (r % 2) * 4} cy={44 + r * 8} r="3" class="person" />
				{/each}
			{/each}
		{:else if scene === 'pulpit'}
			<path d="M0 72 H160 V90 H0 Z" class="floor" />
			<circle cx="80" cy="28" r="11" class="person" />
			<path d="M60 70 Q62 42 80 40 Q98 42 100 70 Z" class="robe" />
			<path d="M46 52 H114 L108 90 H52 Z" class="wood" />
			<rect x="70" y="60" width="20" height="14" rx="1" class="cloth" />
		{:else if scene === 'choir'}
			<path d="M0 74 H160 V90 H0 Z" class="floor" />
			{#each [0, 1, 2] as r (r)}
				{#each [0, 1, 2, 3, 4, 5, 6] as c (c)}
					<circle cx={22 + c * 19 + (r % 2) * 9} cy={26 + r * 17} r="6" class="person" />
					<rect
						x={16 + c * 19 + (r % 2) * 9}
						y={33 + r * 17}
						width="12"
						height="8"
						rx="2"
						class="robe"
					/>
				{/each}
			{/each}
		{:else if scene === 'font'}
			<path d="M0 74 H160 V90 H0 Z" class="floor" />
			<path d="M52 30 H108 Q104 50 80 52 Q56 50 52 30 Z" class="stone" />
			<rect x="74" y="52" width="12" height="20" class="stone" />
			<rect x="62" y="72" width="36" height="5" rx="1" class="stone" />
			<path d="M58 32 Q80 40 102 32" class="water" />
		{/if}
	</svg>
	{#if picture === 'frozen'}
		<figcaption class="flag"><Icon name="pause" size={14} /> Picture frozen</figcaption>
	{:else if picture === 'black'}
		<figcaption class="flag"><Icon name="alert" size={14} /> No picture</figcaption>
	{/if}
</figure>

<style>
	.scene {
		position: relative;
		margin: 0;
		aspect-ratio: 16 / 9;
		border-radius: 6px;
		overflow: hidden;
		background: #0d1620;
	}
	svg {
		display: block;
		width: 100%;
		height: 100%;
	}
	/* A drawn stand-in for a camera picture: the same colours in both themes, like a monitor. */
	.bg {
		fill: #2b3a4a;
	}
	.black {
		fill: #000;
	}
	.floor {
		fill: #45392e;
	}
	.arch {
		fill: none;
		stroke: #6f8396;
		stroke-width: 2;
	}
	.wood {
		fill: #8a6a48;
	}
	.cloth {
		fill: #d8d2c4;
	}
	.robe {
		fill: #3c4f8a;
	}
	.person {
		fill: #e3c3a4;
	}
	.stone {
		fill: #a9adb1;
	}
	.water {
		fill: none;
		stroke: #8fc4e8;
		stroke-width: 2;
	}
	.card {
		fill: #f4f1ea;
	}
	.t1,
	.t2 {
		text-anchor: middle;
		fill: #1b2430;
		font-family: inherit;
	}
	.t1 {
		font-size: 9px;
		font-weight: 700;
	}
	.t2 {
		font-size: 6px;
	}
	.line {
		fill: #f4f1ea;
	}
	.wash {
		fill: #3b3f7a;
	}
	.soft {
		fill: #6f8396;
	}
	.frozen svg {
		filter: grayscale(0.6) brightness(0.8);
	}
	.flag {
		position: absolute;
		left: 6px;
		bottom: 6px;
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 2px 8px;
		border-radius: 4px;
		background: #000c;
		color: #fff;
		font-size: var(--t-xs);
		font-weight: 700;
	}
</style>
