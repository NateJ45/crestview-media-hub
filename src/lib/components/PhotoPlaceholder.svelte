<script lang="ts">
	// A picture slot. With `photo` it shows the real (approved) photo. Without one it draws
	// a finished panel in the job's colour: a viewfinder frame around the job's icon. It is
	// decoration (the job's name sits beside it), so it carries no text and no alt.
	// Never show "photo to come" wording on a live page.
	import type { JobKey } from '#lib/content/hub.js';
	import { photoSrc, photoSrcset, type Photo } from '#lib/content/photos.js';
	import Icon from './Icon.svelte';

	type IconName = import('svelte').ComponentProps<typeof Icon>['name'];

	let {
		tone,
		icon = 'camera',
		height,
		photo,
		sizes = '(min-width: 1024px) 50vw, 100vw',
		loading = 'lazy'
	}: {
		/** Kept for the content files; not shown. */
		label?: string;
		tone?: JobKey;
		icon?: IconName;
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
		style:object-position={photo.position}
	/>
{:else}
	<div
		class="ph"
		data-vt-photo
		aria-hidden="true"
		style:height
		style:--art={tone ? `var(--${tone}solid)` : 'var(--sky)'}
		style:--art-bg={tone ? `var(--${tone}bg)` : 'var(--skybg)'}
	>
		<span class="frame">
			<span class="corner tl"></span><span class="corner tr"></span>
			<span class="corner bl"></span><span class="corner br"></span>
			<span class="disc"><Icon name={icon} size={44} stroke={1.6} /></span>
		</span>
	</div>
{/if}

<style>
	.photo {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		border-radius: var(--r-xl);
		background: var(--ph);
	}
	.ph {
		position: relative;
		width: 100%;
		height: 100%;
		min-height: 160px;
		border-radius: var(--r-xl);
		display: grid;
		place-items: center;
		overflow: hidden;
		background:
			radial-gradient(
				120% 90% at 50% 110%,
				color-mix(in srgb, var(--art) 26%, transparent),
				transparent 70%
			),
			var(--art-bg);
		color: var(--art);
	}
	/* A viewfinder: four corner marks around the icon. */
	.frame {
		position: relative;
		width: min(62%, 300px);
		aspect-ratio: 3 / 2;
		display: grid;
		place-items: center;
	}
	.corner {
		position: absolute;
		width: 26px;
		height: 26px;
		border: 3px solid color-mix(in srgb, var(--art) 70%, transparent);
	}
	.tl {
		top: 0;
		left: 0;
		border-right: 0;
		border-bottom: 0;
		border-top-left-radius: var(--r-xs);
	}
	.tr {
		top: 0;
		right: 0;
		border-left: 0;
		border-bottom: 0;
		border-top-right-radius: var(--r-xs);
	}
	.bl {
		bottom: 0;
		left: 0;
		border-right: 0;
		border-top: 0;
		border-bottom-left-radius: var(--r-xs);
	}
	.br {
		bottom: 0;
		right: 0;
		border-left: 0;
		border-top: 0;
		border-bottom-right-radius: var(--r-xs);
	}
	.disc {
		width: 84px;
		height: 84px;
		border-radius: var(--r-pill);
		display: grid;
		place-items: center;
		background: var(--sf);
		box-shadow: 0 0 0 1px color-mix(in srgb, var(--art) 30%, transparent); /* raw-ok: ring in a mixed colour */
	}
</style>
