<script lang="ts">
	// A picture you tap to set its focal point (the part that stays in view when a slot crops
	// it), with the trim shown as a dimmed edge and three crop previews underneath. Arrow keys
	// nudge the point, so it works without a pointer. The saved values travel in the form that
	// holds the matching hidden fields.
	let {
		src,
		srcset,
		alt,
		width,
		height,
		fx = $bindable(0.5),
		fy = $bindable(0.5),
		trim
	}: {
		src: string;
		srcset?: string;
		alt: string;
		width: number;
		height: number;
		fx?: number;
		fy?: number;
		trim: { left: number; top: number; right: number; bottom: number };
	} = $props();

	function setFocus(e: MouseEvent) {
		const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
		fx = Math.round(((e.clientX - r.left) / r.width) * 1000) / 1000;
		fy = Math.round(((e.clientY - r.top) / r.height) * 1000) / 1000;
	}
	function nudge(e: KeyboardEvent) {
		const step = 0.05;
		const keys: Record<string, [number, number]> = {
			ArrowLeft: [-step, 0],
			ArrowRight: [step, 0],
			ArrowUp: [0, -step],
			ArrowDown: [0, step]
		};
		const d = keys[e.key];
		if (!d) return;
		e.preventDefault();
		fx = Math.min(1, Math.max(0, Math.round((fx + d[0]) * 100) / 100));
		fy = Math.min(1, Math.max(0, Math.round((fy + d[1]) * 100) / 100));
	}
</script>

<button
	type="button"
	class="focus"
	onclick={setFocus}
	onkeydown={nudge}
	aria-label="Set the focal point. Tap the important part, or use the arrow keys."
>
	<img {src} {srcset} sizes="(min-width: 1024px) 50vw, 100vw" {alt} {width} {height} />
	<span
		class="trim"
		style:inset="{trim.top}% {trim.right}% {trim.bottom}% {trim.left}%"
		aria-hidden="true"
	></span>
	<span class="dot" style:left="{fx * 100}%" style:top="{fy * 100}%" aria-hidden="true"></span>
</button>
<p>
	Tap the most important part. When a page shows the picture cropped, that part stays in view. {width}
	by {height} pixels.
</p>
<div class="previews" aria-label="How it crops">
	{#each [['Wide', '16 / 9'], ['Square', '1 / 1'], ['Tall', '3 / 4']] as [label, ratio] (label)}
		<figure>
			<img
				{src}
				alt=""
				style:aspect-ratio={ratio}
				style:object-position="{fx * 100}% {fy * 100}%"
			/>
			<figcaption>{label}</figcaption>
		</figure>
	{/each}
</div>

<style>
	.focus {
		position: relative;
		display: block;
		width: 100%;
		padding: 0;
		border: 0;
		background: var(--sf2);
		border-radius: var(--r-sm);
		overflow: hidden;
		cursor: crosshair;
	}
	.focus:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 3px;
	}
	.focus img {
		display: block;
		width: 100%;
		height: auto;
	}
	.trim {
		position: absolute;
		box-shadow: 0 0 0 100vmax color-mix(in srgb, var(--black) 45%, transparent); /* raw-ok: 100vmax veil outside the crop box, not an elevation */
		pointer-events: none;
	}
	.dot {
		position: absolute;
		width: 28px;
		height: 28px;
		margin: calc(var(--s-3) * -1) 0 0 calc(var(--s-3) * -1); /* raw-ok: half the 28px dot centres it on the point; 14px has no step */
		border-radius: 50%;
		border: 3px solid var(--white);
		box-shadow: 0 0 0 2px color-mix(in srgb, var(--black) 55%, transparent); /* raw-ok: dark edge so the white dot reads on any picture */
		pointer-events: none;
		transition:
			left var(--dur-1) var(--ease-out),
			top var(--dur-1) var(--ease-out);
	}
	.previews {
		display: grid;
		grid-template-columns: 1.6fr 1fr 0.8fr;
		gap: var(--s-3);
		align-items: end;
	}
	.previews figure {
		margin: 0;
	}
	.previews img {
		width: 100%;
		object-fit: cover;
		border-radius: var(--r-sm);
		display: block;
	}
	figcaption {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	@media (prefers-reduced-motion: reduce) {
		.dot {
			transition: none;
		}
	}
</style>
