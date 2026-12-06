<script lang="ts">
	// "Preview, not live": the strip over a public page drawn from its saved working copy
	// (/preview/<slug>). It is pinned to the top and sets --above-top to its height, so the
	// public corners (TopLine, fixed) start below it; `height` lets the page move down too.
	// DESIGN.md "Page editor".
	let { words, height = $bindable(0) }: { words: string; height?: number } = $props();

	$effect(() => {
		const root = document.documentElement;
		root.style.setProperty('--above-top', `${height}px`);
		return () => root.style.removeProperty('--above-top');
	});
</script>

<div class="pv-bar" role="status" bind:clientHeight={height}>
	<strong>Preview, not live.</strong>
	<span>{words}</span>
</div>

<style>
	:global(main#main:has(> .pv-bar)) {
		padding-top: var(--above-top, 0px);
	}
	.pv-bar {
		position: fixed;
		inset: 0 0 auto 0;
		z-index: var(--z-top);
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-3);
		padding: var(--s-2) var(--gutter);
		/* The tint is see-through; a solid base keeps the page from showing through it. */
		background: linear-gradient(var(--warnbg), var(--warnbg)), var(--page);
		color: var(--ink);
		border-bottom: 1px solid var(--ln);
		font-size: var(--t-sm);
	}
	.pv-bar strong {
		color: var(--warn);
	}
</style>
