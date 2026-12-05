<script lang="ts">
	// A picture inside a message (team chat step 5): lazy loaded, sized from its stored width and
	// height before it arrives (no layout shift), a very tall one cropped to a calm height. It is a
	// button that opens the viewer; its label is the alt text, so a screen reader hears the caption
	// or "Picture from <first name>". A grey well shows while it loads; nothing shimmers.
	// A "tap to show" picture (build A1) is blurred under a cover until the first tap, which only
	// uncovers it; the next tap opens the viewer.
	import type { ChatPicture } from '#lib/chat.js';

	let {
		picture,
		onopen,
		pending = false
	}: {
		picture: Pick<ChatPicture, 'url' | 'alt' | 'width' | 'height' | 'spoiler'>;
		onopen?: (from: HTMLElement) => void;
		/** A picture still on its way (a local preview): not a button yet. */
		pending?: boolean;
	} = $props();

	// Keep very tall and very wide pictures within a calm frame; the viewer shows the whole thing.
	const ratio = $derived(
		picture.width > 0 && picture.height > 0
			? Math.min(2, Math.max(0.6, picture.width / picture.height))
			: 4 / 3
	);
	let loaded = $state(false);
	// A tile is keyed on its picture, so the first value is the one it keeps.
	// svelte-ignore state_referenced_locally
	let covered = $state(!!picture.spoiler);
	// A cached picture can finish before this runs: check `complete` as well as listening.
	function ready(img: HTMLImageElement) {
		const done = () => (loaded = true);
		if (img.complete && img.naturalWidth) done();
		img.addEventListener('load', done);
		img.addEventListener('error', done);
		return { destroy: () => img.removeEventListener('load', done) };
	}
</script>

{#if pending || !onopen}
	<span class="tile" style:aspect-ratio={ratio}>
		<img src={picture.url} alt={picture.alt} class="loaded" />
	</span>
{:else}
	<button
		type="button"
		class="tile open"
		style:aspect-ratio={ratio}
		class:covered
		aria-label={covered ? 'Spoiler picture, tap to show' : `Open picture: ${picture.alt}`}
		onclick={(e) => (covered ? (covered = false) : onopen?.(e.currentTarget))}
	>
		<img
			src={picture.url}
			alt=""
			width={picture.width || undefined}
			height={picture.height || undefined}
			loading="lazy"
			decoding="async"
			class:loaded
			use:ready
		/>
		{#if covered}<span class="veil" aria-hidden="true">Tap to show</span>{/if}
	</button>
{/if}

<style>
	.tile {
		display: block;
		position: relative;
		width: min(100%, 18rem);
		max-height: 20rem;
		margin-block: var(--s-1);
		padding: 0;
		overflow: hidden;
		border: 0;
		border-radius: var(--r-sm);
		background: var(--sf2);
		box-shadow: var(--ring);
	}
	.open {
		cursor: zoom-in;
	}
	.covered {
		cursor: pointer;
	}
	.covered img {
		filter: blur(var(--s-5));
		transform: scale(1.1);
	}
	.veil {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		background: color-mix(in srgb, var(--ink) 55%, transparent);
		color: var(--card);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		opacity: 0;
		transition:
			opacity var(--dur-2) var(--ease-out),
			transform var(--dur-2) var(--ease-out);
	}
	img.loaded {
		opacity: 1;
	}
	.open:hover img {
		transform: scale(1.02);
	}
	.open:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 2px; /* raw-ok: the ring sits just outside the picture */
	}
	@media (prefers-reduced-motion: reduce) {
		img {
			transition: none;
		}
		.open:hover img {
			transform: none;
		}
	}
</style>
