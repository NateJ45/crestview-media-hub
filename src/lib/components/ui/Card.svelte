<script lang="ts">
	// The basic surface. `href` makes the whole card one link (keep only one link
	// inside). `job` adds a coloured top edge for that job; the job's name must still
	// appear in the card. `flush` drops the padding for cards holding lists or tables.
	import type { Snippet } from 'svelte';

	type Job = 'sound' | 'pp' | 'stream' | 'cam';

	let {
		as = 'section',
		href,
		pad = 'md',
		tone = 'default',
		job,
		label,
		children
	}: {
		as?: 'section' | 'article' | 'div' | 'li';
		href?: string;
		pad?: 'md' | 'lg' | 'flush';
		tone?: 'default' | 'tint' | 'sky' | 'warn';
		job?: Job;
		/** Accessible name for a section card without its own heading. */
		label?: string;
		children: Snippet;
	} = $props();
</script>

{#if href}
	<a
		{href}
		class="card link pad-{pad} tone-{tone}"
		class:job={!!job}
		style:--jobc={job ? `var(--${job}solid)` : undefined}
	>
		{@render children()}
	</a>
{:else}
	<svelte:element
		this={as}
		class="card pad-{pad} tone-{tone}"
		class:job={!!job}
		style:--jobc={job ? `var(--${job}solid)` : undefined}
		aria-label={label}
	>
		{@render children()}
	</svelte:element>
{/if}

<style>
	.card {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
		min-width: 0;
		background: var(--sf);
		border-radius: var(--r-lg);
		box-shadow: var(--e-1);
		color: var(--ink);
		overflow: hidden;
	}
	.pad-md {
		padding: var(--s-5);
	}
	.pad-lg {
		padding: var(--s-6) var(--s-5);
	}
	.pad-flush {
		padding: 0;
		gap: 0;
	}
	@media (min-width: 1024px) {
		.pad-md {
			padding: var(--s-6);
		}
		.pad-lg {
			padding: var(--s-8);
		}
	}
	.tone-tint {
		background: var(--sf2);
		box-shadow: none;
	}
	.tone-sky {
		background: var(--skybg);
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--sky) 30%, transparent);
	}
	.tone-warn {
		background: var(--warnbg);
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--warn) 30%, transparent);
	}
	.job::before {
		content: '';
		position: absolute;
		inset: 0 0 auto;
		height: 5px;
		background: var(--jobc);
	}
	.link {
		text-decoration: none;
		transition:
			box-shadow var(--dur-2) var(--press),
			transform var(--dur-1) var(--press);
	}
	@media (hover: hover) {
		.link:hover {
			box-shadow: var(--e-2);
			transform: translateY(var(--lift));
		}
	}
	.link:active {
		transform: scale(0.985);
	}
</style>
