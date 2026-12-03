<script lang="ts">
	// Is this today's document? A square lamp with a shape and the word, never red or green:
	// Current is the quiet blue tick, Superseded the amber "replaced" arrows, Historical a plain
	// grey clock. DESIGN.md "Document library".
	import { LIBRARY_STATUS_WORDS, type LibraryStatus } from '#lib/library.js';

	let { status }: { status: LibraryStatus } = $props();
</script>

<span class="lamp {status}">
	<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
		{#if status === 'current'}
			<path d="M2.5 8.500l3.500 3.500 7.500-8" />
		{:else if status === 'superseded'}
			<path d="M2.500 5.500h9.500M9 2.500l3 3-3 3M13.500 11.500h-9" />
		{:else}
			<path d="M8 1.800a6.200 6.200 0 100 12.400A6.200 6.200 0 008 1.800zM8 4.800V8l2.300 1.600" />
		{/if}
	</svg>
	{LIBRARY_STATUS_WORDS[status]}
</span>

<style>
	.lamp {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: 1.75rem;
		padding: var(--s-h) var(--s-2h);
		border-radius: var(--r-xs);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		line-height: var(--lh-snug);
		white-space: nowrap;
		transition:
			background-color var(--dur-2) var(--ease-out),
			color var(--dur-2) var(--ease-out);
	}
	svg {
		flex: none;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.current {
		background: var(--accbg);
		color: var(--acc);
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--acc) 30%, transparent); /* raw-ok: tinted ring, the rings are fixed colours */
	}
	.superseded {
		background: var(--warnbg);
		color: var(--warn);
		box-shadow: var(--ring-warn);
	}
	.historical {
		background: var(--sf2);
		color: var(--ink2);
		box-shadow: var(--ring-firm);
	}
</style>
