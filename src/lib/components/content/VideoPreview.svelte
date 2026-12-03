<script lang="ts">
	// A library video in a tile: the poster, then a silent preview while the tile is hovered or
	// focused (`active`, set by the tile), and a play/pause button for touch and keyboard (it
	// sits outside the tile's link: a button inside a link is not allowed). With reduced motion
	// nothing plays by itself; the button still works. Never autoplays sound.
	import IconButton from '../ui/IconButton.svelte';
	import { prefersReducedMotion } from '#lib/motion.js';

	let {
		src,
		poster,
		label,
		active = false
	}: {
		src: string;
		poster: string | null;
		/** What the video shows (its description), for the button: "Play a preview of …". */
		label: string;
		/** The tile is hovered or has focus. */
		active?: boolean;
	} = $props();

	let el = $state<HTMLVideoElement>();
	let pinned = $state(false);
	let playing = $state(false);

	$effect(() => {
		const v = el;
		if (!v) return;
		const want = pinned || (active && !prefersReducedMotion());
		if (want && v.paused) v.play().catch(() => (pinned = false));
		if (!want && !v.paused) v.pause();
	});
</script>

<div class="vp">
	<!-- Muted preview; the video's own page has the player with controls. -->
	<video
		bind:this={el}
		{src}
		poster={poster ?? undefined}
		muted
		loop
		playsinline
		preload={poster ? 'none' : 'metadata'}
		aria-hidden="true"
		tabindex="-1"
		onplay={() => (playing = true)}
		onpause={() => (playing = false)}
	></video>
	<span class="btn">
		<IconButton
			icon={playing ? 'pause' : 'play'}
			label={playing ? `Pause the preview of ${label}` : `Play a preview of ${label}`}
			aria-pressed={pinned}
			onclick={() => (pinned = !playing)}
		/>
	</span>
</div>

<style>
	.vp {
		position: relative;
	}
	video {
		display: block;
		width: 100%;
		height: auto;
		aspect-ratio: 3 / 2;
		object-fit: cover;
		background: var(--sf2);
	}
	.btn {
		position: absolute;
		right: var(--s-2);
		bottom: var(--s-2);
		border-radius: var(--r-sm);
		background: var(--sf);
		box-shadow: var(--e-2);
	}
</style>
