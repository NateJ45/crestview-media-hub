<script lang="ts">
	// A picture slot. With `photo` it shows the real (approved) photo. Without one it draws
	// a finished panel in the job's colour: a viewfinder frame around the job's icon. It is
	// decoration (the job's name sits beside it), so it carries no text and no alt.
	// Never show "photo to come" wording on a live page.
	// The Camera job's photo is drawn as a programme monitor: the worship the camera sends out,
	// with a camera tag, a lower third and level bars over it (decoration, in the job's colour,
	// never the red and green that mean Live and Next).
	// A job may also have a short clip (`clip`): it plays over the photo and under the job's
	// screen, so the screen's marks stay on top. This component only draws the video (muted,
	// looped, never autoplaying): the card that owns it decides when it plays and offers Pause,
	// finding it by `data-clip`. No poster: until it plays the photo shows through.
	import type { JobKey } from '#lib/content/hub.js';
	import { photoSrc, photoSrcset, type Photo } from '#lib/content/photos.js';
	import Icon from './Icon.svelte';

	type IconName = import('svelte').ComponentProps<typeof Icon>['name'];

	let {
		tone,
		icon = 'camera',
		height,
		photo,
		clip = null,
		clipKey,
		sizes = '(min-width: 1024px) 50vw, 100vw',
		loading = 'lazy'
	}: {
		/** Kept for the content files; not shown. */
		label?: string;
		tone?: JobKey;
		icon?: IconName;
		height?: string;
		photo?: Photo;
		/** A ready library clip for this job; drawn only over a photo. */
		clip?: { src: string } | null;
		/** The `data-clip` value the owning card looks the video up by. */
		clipKey?: string;
		sizes?: string;
		/** Lazy loading never fires inside the get-involved accordion's clipped panels. */
		loading?: 'lazy' | 'eager';
	} = $props();
</script>

{#if photo && tone}
	<div class="monitor" data-vt-photo style:height style:--osd={`var(--${tone}solid)`}>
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
			style:object-position={photo.position}
		/>
		{#if clip}
			<video
				class="photo clip"
				data-clip={clipKey}
				muted
				playsinline
				loop
				preload="none"
				aria-hidden="true"
				tabindex="-1"
			>
				<source src={clip.src} type="video/mp4" />
			</video>
		{/if}
		<span class="osd" aria-hidden="true">
			{#if tone === 'sound'}
				<span class="plate tl"><span class="dot"></span>CH 3</span>
				<span class="plate bl third"><strong>Lead vocal</strong><span>Sound desk</span></span>
				<span class="plate br strip">
					<span class="fader"><b></b></span>
					<i style:--lv="72%"></i><i style:--lv="58%"></i>
				</span>
			{:else if tone === 'pp'}
				<span class="plate tl"><span class="dot"></span>On screen</span>
				<span class="plate bl slides">
					<span class="slide"></span><span class="slide on"></span><span class="slide"></span>
					<span class="slide"></span>
				</span>
				<span class="plate br">Slide 2 of 4</span>
			{:else if tone === 'stream'}
				<span class="plate tl"><span class="dot"></span>Stream</span>
				<span class="plate tr">1080p</span>
				<span class="plate bl player">
					<span class="play"></span><span class="scrub"><b></b></span>
				</span>
			{:else if tone === 'cam'}
				<span class="plate tl"><span class="dot"></span>CAM 1</span>
				<span class="plate tr">PGM</span>
				<span class="plate bl third">
					<strong>Sunday worship</strong><span>Crestview Presbyterian</span>
				</span>
				<span class="plate br strip"><i style:--lv="78%"></i><i style:--lv="64%"></i></span>
			{:else if tone === 'photo'}
				<span class="finder">
					<span class="corner tl"></span><span class="corner tr"></span>
					<span class="corner bl"></span><span class="corner br"></span>
					<span class="focus"></span>
				</span>
				<span class="plate tr">1/250 &nbsp; f/2.8 &nbsp; ISO 800</span>
			{:else if tone === 'video'}
				<span class="thirds"></span>
				<span class="plate tl"><span class="dot"></span>00:00:12:08</span>
				<span class="plate tr">4K 24</span>
			{/if}
		</span>
	</div>
{:else if photo}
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
	.clip {
		position: absolute;
		inset: 0;
		background: none;
	}
	/* A job's photo wears that job's screen: a channel strip for Sound, the slide row for
	   ProPresenter, a player for Stream, a programme monitor for Camera, a viewfinder for Photo
	   and a record frame for Video. Decoration only, in the job's own colour. */
	.monitor {
		position: relative;
		width: 100%;
		height: 100%;
		border-radius: var(--r-xl);
		overflow: hidden;
		container-type: inline-size;
		--osd-bg: rgba(
			2,
			16,
			40,
			0.74
		); /* raw-ok: a dark plate that keeps white text AA over any photo */
		--osd-dim: rgba(255, 255, 255, 0.24); /* raw-ok: the unlit part of a bar on the dark plate */
	}
	.osd {
		position: absolute;
		inset: 0;
		pointer-events: none;
		color: var(--white);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-caps);
		line-height: var(--lh-snug);
	}
	/* Small cards keep the picture clear: only the corner tag stays. */
	@container (max-width: 260px) {
		.osd > :not(.tl) {
			display: none;
		}
	}
	.plate {
		position: absolute;
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		padding: var(--s-1) var(--s-2);
		border-radius: var(--r-xs);
		background: var(--osd-bg);
		white-space: nowrap;
	}
	.plate.tl {
		top: var(--s-3);
		left: var(--s-3);
	}
	.plate.tr {
		top: var(--s-3);
		right: var(--s-3);
	}
	/* A card that draws its own label over a bottom corner turns that corner's plate off:
	   --osd-bl: none or --osd-br: none on the picture's wrapper. */
	.plate.bl {
		display: var(--osd-bl, inline-flex);
		bottom: var(--s-3);
		left: var(--s-3);
	}
	.plate.br {
		display: var(--osd-br, inline-flex);
		bottom: var(--s-3);
		right: var(--s-3);
	}
	.dot {
		width: 8px;
		height: 8px;
		border-radius: var(--r-pill);
		background: var(--osd);
	}
	.plate.third {
		display: var(--osd-bl, grid);
		gap: 0;
		padding: var(--s-2) var(--s-3);
		border-radius: 0;
		border-left: 3px solid var(--osd);
		font-weight: var(--w-medium);
		letter-spacing: 0;
	}
	.third strong {
		font-size: var(--t-sm);
	}
	/* Level bars, and Sound's fader beside them. */
	.strip {
		align-items: stretch;
		gap: var(--s-1);
		height: 38%;
		min-height: 56px;
		padding: var(--s-1h);
	}
	.strip i,
	.fader {
		width: 6px;
		border-radius: var(--r-pill);
	}
	.strip i {
		background: linear-gradient(to top, var(--osd) var(--lv), var(--osd-dim) var(--lv));
	}
	.fader {
		position: relative;
		margin-right: var(--s-2);
		background: var(--osd-dim);
	}
	.fader b {
		position: absolute;
		left: 50%;
		bottom: 62%;
		width: 16px;
		height: 8px;
		border-radius: 2px; /* raw-ok: a fader cap, smaller than the smallest radius token */
		background: var(--white);
		transform: translateX(-50%);
	}
	/* ProPresenter: the row of slides, one on screen. */
	.slides {
		gap: var(--s-1);
		padding: var(--s-1h);
	}
	.slide {
		width: 30px;
		aspect-ratio: 16 / 9;
		border-radius: 2px; /* raw-ok: a thumbnail, smaller than the smallest radius token */
		background: var(--osd-dim);
	}
	.slide.on {
		background: var(--osd);
		outline: 2px solid var(--white);
	}
	/* Stream: a player bar. */
	.player {
		right: var(--s-3);
		padding: var(--s-2) var(--s-3);
	}
	.play {
		border-left: 9px solid var(--white);
		border-block: 6px solid transparent;
	}
	.scrub {
		flex: 1;
		height: 4px;
		border-radius: var(--r-pill);
		background: var(--osd-dim);
	}
	.scrub b {
		display: block;
		width: 64%;
		height: 100%;
		border-radius: inherit;
		background: var(--osd);
	}
	/* Photo: a viewfinder with a focus square. */
	.finder {
		position: absolute;
		inset: 12%;
		display: grid;
		place-items: center;
		--art: var(--white);
	}
	.focus {
		width: 44px;
		height: 44px;
		border: 2px solid var(--osd);
		border-radius: var(--r-xs);
		box-shadow: 0 0 0 1px var(--osd-bg); /* raw-ok: a one pixel ring in the plate colour */
	}
	/* Video: rule-of-thirds guides. */
	.thirds {
		position: absolute;
		inset: 0;
		background:
			linear-gradient(
				to right,
				transparent 33.2%,
				var(--osd-dim) 33.2% 33.5%,
				transparent 33.5% 66.5%,
				var(--osd-dim) 66.5% 66.8%,
				transparent 66.8%
			),
			linear-gradient(
				to bottom,
				transparent 33.2%,
				var(--osd-dim) 33.2% 33.6%,
				transparent 33.6% 66.4%,
				var(--osd-dim) 66.4% 66.8%,
				transparent 66.8%
			);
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
