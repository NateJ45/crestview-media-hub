<script lang="ts">
	// A page shown in a frame at phone or desktop width, scaled down to fit its box. The frame
	// is sandboxed by the browser's same-origin rules and never scripted from here. With `fill`
	// the frame is as tall as its box (the page editor's preview), instead of a fixed height.
	let {
		src,
		title,
		device,
		fill = false
	}: { src: string; title: string; device: 'phone' | 'desktop'; fill?: boolean } = $props();

	let boxW = $state(0);
	let boxH = $state(0);
	const wide = $derived(device === 'phone' ? 390 : 1280);
	const scale = $derived(boxW ? Math.min(1, boxW / wide) : 1);
	// Until the scripts have measured the box, the page would show at full size with both sides cut
	// off: the empty sheet waits instead, at the width it will have.
	const measured = $derived(boxW > 0);
	const tall = $derived(
		fill && boxH ? Math.max(320, Math.round((boxH - 2) / scale)) : device === 'phone' ? 780 : 860
	);
	const frame = $derived({ w: wide, h: device === 'phone' && fill ? Math.min(tall, 844) : tall });
</script>

<div class="box" class:fill bind:clientWidth={boxW} bind:clientHeight={boxH}>
	<div
		class="clip"
		style:width={measured ? `${frame.w * scale}px` : '100%'}
		style:height={measured || !fill ? `${frame.h * scale}px` : '100%'}
	>
		<iframe
			{title}
			{src}
			width={frame.w}
			height={frame.h}
			style:transform="scale({scale})"
			style:visibility={measured ? undefined : 'hidden'}
			loading="lazy"
		></iframe>
	</div>
</div>

<style>
	.box {
		width: 100%;
		display: flex;
		justify-content: center;
		min-width: 0;
	}
	.box.fill {
		height: 100%;
		min-height: 0;
		align-items: flex-start;
	}
	.clip {
		flex: none;
		overflow: hidden;
		border: 1px solid var(--ln2);
		border-radius: var(--r-sm);
		background: var(--white);
		transition: width var(--dur-2) var(--ease-out);
	}
	iframe {
		display: block;
		border: 0;
		transform-origin: 0 0;
	}
	@media (prefers-reduced-motion: reduce) {
		.clip {
			transition: none;
		}
	}
</style>
