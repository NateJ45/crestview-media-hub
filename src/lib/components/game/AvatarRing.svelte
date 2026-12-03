<script lang="ts">
	// A person's initial inside a ring that is their level (docs/DESIGN.md "Game layer"): ten
	// segments, one lit per level, in their accent. Frames: segments, a plain ring, a double ring
	// (level 5), or none. Decorative: the name and "Level N, Title" are always written beside it.
	// Changing the accent or frame cross-fades (stroke colour and opacity only).
	// Inside the ring: the person's chosen face (picture, emblem or coloured initial, looked up
	// through face-for.ts like the shared Avatar), else their initial. A picture fills a little
	// more of the ring than an initial, so it reads at the rail's 32px.
	import { facePictureId, faceSrc } from '#lib/profiles.js';
	import { initialOf } from '../ui/data-table.js';
	import Emblem from '../ui/Emblem.svelte';
	import { faceFor } from '../ui/face-for.js';
	import { accentColor, type AccentId, type FrameId } from '#lib/rewards.js';
	import { MAX_LEVEL } from '#lib/xp.js';

	let {
		name,
		level,
		accent = '',
		frame = 'segments',
		size = 40
	}: {
		name: string;
		level: number;
		accent?: AccentId;
		frame?: FrameId;
		size?: 32 | 40 | 56 | 72;
	} = $props();

	const colour = $derived(accentColor(accent, level));
	const R = 21;
	const C = 2 * Math.PI * R;
	const gap = 2.2;
	const seg = C / MAX_LEVEL - gap;
	const shown = $derived(faceFor(name));
	const tone = $derived(shown && 'tone' in shown ? shown.tone : '');
	// A picture that will not load (just removed or hidden) falls back to the initial.
	let broken = $state('');
	const photoId = $derived(
		facePictureId(shown) && broken !== facePictureId(shown) ? facePictureId(shown) : null
	);
	const inner = $derived(Math.round(size * (photoId ? 0.74 : 0.62)));
</script>

<span class="ring" style:--size="{size}px" style:--c={colour} aria-hidden="true">
	{#if frame !== 'none'}
		<svg viewBox="0 0 48 48" focusable="false">
			{#if frame === 'segments'}
				{#each Array.from({ length: MAX_LEVEL }, (_, i) => i) as i (i)}
					<circle
						class="seg"
						class:lit={i < level}
						cx="24"
						cy="24"
						r={R}
						stroke-dasharray="{seg} {C - seg}"
						stroke-dashoffset={-(i * (C / MAX_LEVEL))}
					/>
				{/each}
			{:else}
				<circle class="seg lit" cx="24" cy="24" r={R} />
				{#if frame === 'double'}<circle class="seg lit two" cx="24" cy="24" r="17.5" />{/if}
			{/if}
		</svg>
	{/if}
	<span
		class="in"
		class:toned={tone}
		style:--avbg={tone ? `var(--${tone}bg)` : null}
		style:--avink={tone ? `var(--${tone})` : null}
		style:width="{inner}px"
		style:height="{inner}px"
		style:font-size="{inner * 0.45}px"
	>
		{#if photoId}
			<!-- The initial sits under the picture: a slow or failed load never shows a blank disc. -->
			<span class="ini">{initialOf(name)}</span>
			<img
				src={faceSrc(shown, inner)}
				alt=""
				width={inner}
				height={inner}
				decoding="async"
				onerror={() => (broken = photoId ?? '')}
			/>
		{:else if shown?.kind === 'emblem'}
			<Emblem id={shown.emblem} />
		{:else}
			{initialOf(name)}
		{/if}
	</span>
</span>

<style>
	.ring {
		position: relative;
		flex-shrink: 0;
		display: inline-grid;
		place-items: center;
		width: var(--size);
		height: var(--size);
	}
	svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		transform: rotate(-90deg);
	}
	.seg {
		fill: none;
		stroke: var(--ln2);
		stroke-width: 3;
		stroke-linecap: round;
		transition:
			stroke var(--dur-2) var(--ease-out),
			opacity var(--dur-2) var(--ease-out);
	}
	.seg.lit {
		stroke: var(--c);
	}
	.seg.two {
		stroke-width: 1.6;
		opacity: 0.7;
	}
	.in {
		display: grid;
		place-items: center;
		border-radius: var(--r-pill);
		overflow: hidden;
		background: var(--avbg, var(--accbg));
		color: var(--avink, var(--acc));
		font-weight: var(--w-bold);
		line-height: var(--lh-none);
		user-select: none;
	}
	.toned {
		--own-shadow: inset 0 0 0 1.5px var(--avink);
		box-shadow: var(--own-shadow);
	}
	.ini,
	img {
		grid-area: 1 / 1;
	}
	img {
		position: relative;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	@media (prefers-reduced-motion: reduce) {
		.seg {
			transition: none;
		}
	}
</style>
