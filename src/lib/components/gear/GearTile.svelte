<script lang="ts">
	// The kind's icon on a square tint of its job's colour. Decorative.
	import type { GearJob, GearKind } from '#lib/gear.js';
	import type { GearPhoto } from '#lib/server/gear.js';
	import GearIcon from './GearIcon.svelte';

	let {
		kind,
		job,
		size = 48,
		photo = null,
		plain = false
	}: {
		kind: GearKind;
		job: GearJob | '';
		size?: number;
		/** The item's library photo, when it has one: it takes the icon's place. */
		photo?: GearPhoto | null;
		/** No job tint: for a row with no job word beside it (the calmer hub). A photo still fills the tile. */
		plain?: boolean;
	} = $props();
</script>

<span
	class="tile"
	style:width="{size}px"
	style:height="{size}px"
	class:plain={plain && !photo}
	style:background={plain ? undefined : job ? `var(--${job}bg)` : 'var(--sf2)'}
	style:color={plain ? undefined : job ? `var(--${job})` : 'var(--ink2)'}
>
	{#if photo}
		<img
			src={photo.src}
			srcset={photo.srcset}
			sizes="{size * 2}px"
			alt=""
			loading="lazy"
			style:object-position={photo.objectPosition}
		/>
	{:else}
		<GearIcon {kind} size={Math.round(size * 0.55)} />
	{/if}
</span>

<style>
	.tile {
		flex: none;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		border-radius: var(--r-sm);
		overflow: hidden;
	}
	.plain {
		background: transparent;
		color: var(--ink3);
	}
	img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
</style>
