<script lang="ts">
	// A photo slot. With `photo` it shows the real (approved) photo; without one
	// it is a labelled stand-in. `tone` tints the stand-in with a job colour.
	import { placeholderAlt } from '#lib/content/jobs.js';
	import type { JobKey } from '#lib/content/hub.js';
	import { photoSrc, photoSrcset, type Photo } from '#lib/content/photos.js';
	import Icon from './Icon.svelte';

	let {
		label,
		tone,
		height,
		photo,
		sizes = '(min-width: 1024px) 50vw, 100vw',
		loading = 'lazy'
	}: {
		label: string;
		tone?: JobKey;
		height?: string;
		photo?: Photo;
		sizes?: string;
		/** Lazy loading never fires inside the get-involved accordion's clipped panels. */
		loading?: 'lazy' | 'eager';
	} = $props();
</script>

{#if photo}
	<img
		class="photo"
		src={photoSrc(photo)}
		srcset={photoSrcset(photo)}
		{sizes}
		alt={photo.alt}
		width={photo.width}
		height={photo.height}
		{loading}
		decoding="async"
		style:height
	/>
{:else}
	<div
		class="ph"
		role="img"
		aria-label={placeholderAlt(label)}
		style:height
		style:border-color={tone ? `var(--${tone})` : undefined}
		style:background={tone ? `var(--${tone}bg)` : undefined}
	>
		<span class="chip"><Icon name="camera" size={18} />{label}</span>
	</div>
{/if}

<style>
	.photo {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		border-radius: 18px;
		background: var(--ph);
	}
	.ph {
		position: relative;
		width: 100%;
		height: 100%;
		border-radius: 18px;
		border: 2px dashed var(--phln);
		background: var(--ph);
	}
	.chip {
		position: absolute;
		left: 12px;
		right: 12px;
		bottom: 12px;
		width: fit-content;
		max-width: calc(100% - 24px);
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 6px 12px;
		border-radius: 999px;
		background: var(--sf);
		color: var(--ink2);
		font-size: 15px;
		font-weight: 600;
		line-height: 1.3;
	}
	.chip :global(svg) {
		flex-shrink: 0;
	}
</style>
