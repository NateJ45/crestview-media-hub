<script lang="ts">
	// The drawn picture of one block type (`src/lib/blocks/picture.ts`): a tiny wireframe of its
	// layout, in the hub's own tokens so it follows the theme. Decorative: the block's name
	// always sits beside it. `size="sm"` in the sections list, `lg` in the "Add a section" picker.
	import { BLOCK_PICTURES } from '#lib/blocks/picture.js';
	import type { BlockType } from '#lib/blocks/types.js';

	let {
		type,
		size = 'sm',
		muted = false
	}: { type: BlockType; size?: 'sm' | 'lg'; muted?: boolean } = $props();

	const shapes = $derived(BLOCK_PICTURES[type]?.shapes ?? []);
</script>

<svg class="glyph {size}" class:muted viewBox="0 0 48 32" aria-hidden="true" focusable="false">
	{#each shapes as [kind, x, y, w, h], i (i)}
		{#if kind === 'dot'}
			<ellipse class="dot" cx={x + w / 2} cy={y + h / 2} rx={w / 2} ry={h / 2} />
		{:else}
			<rect
				class={kind}
				{x}
				{y}
				width={w}
				height={h}
				rx={kind === 'img' || kind === 'box' ? 1.5 : h / 2}
			/>
		{/if}
	{/each}
</svg>

<style>
	.glyph {
		display: block;
		flex: none;
		aspect-ratio: 3 / 2;
		border-radius: var(--r-xs);
		background: var(--sf);
		box-shadow: inset 0 0 0 var(--ring-w-1) var(--ln);
		overflow: hidden;
	}
	.sm {
		width: var(--tap);
	}
	.lg {
		width: 100%;
	}
	.muted {
		opacity: 0.5; /* raw-ok: a hidden section's picture, between ink and nothing */
	}
	.img {
		fill: var(--accbg);
	}
	.head {
		fill: var(--ink2);
	}
	.line {
		fill: var(--ln2);
	}
	.btn,
	.dot {
		fill: var(--acc);
	}
	.box {
		fill: var(--sf2);
		stroke: var(--ln2);
		stroke-width: 0.75; /* raw-ok: a hairline in the drawing's own 48-unit grid */
	}
</style>
