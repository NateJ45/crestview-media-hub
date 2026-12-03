<script lang="ts">
	// A page shown in a frame at phone or desktop width, scaled down to fit its box. The frame
	// is sandboxed by the browser's same-origin rules and never scripted from here.
	let { src, title, device }: { src: string; title: string; device: 'phone' | 'desktop' } =
		$props();

	let boxW = $state(0);
	const scale = $derived(boxW ? Math.min(1, boxW / (device === 'phone' ? 390 : 1280)) : 1);
	const frame = $derived(device === 'phone' ? { w: 390, h: 780 } : { w: 1280, h: 860 });
</script>

<div class="box" bind:clientWidth={boxW}>
	<div class="clip" style:width="{frame.w * scale}px" style:height="{frame.h * scale}px">
		<iframe
			{title}
			{src}
			width={frame.w}
			height={frame.h}
			style:transform="scale({scale})"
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
	.clip {
		overflow: hidden;
		border: 1px solid var(--ln2);
		border-radius: var(--r-sm);
		background: var(--white);
		transition:
			width var(--dur-2) var(--ease-out),
			height var(--dur-2) var(--ease-out);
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
