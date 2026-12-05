<script lang="ts">
	// One section of the map inspector (`MapShell`): a headed block that folds. The header is a
	// real button (40px, 44px on touch) with the section's name, an optional count and a
	// chevron; the body glides open and shut (`expand`).
	import type { Snippet } from 'svelte';
	import { expand } from '#lib/motion.js';
	import Icon from '../Icon.svelte';

	let {
		title,
		figure,
		open = $bindable(true),
		flush = false,
		tour,
		children
	}: {
		title: string;
		/** A count beside the title. */
		figure?: number | string;
		open?: boolean;
		/** The body holds a list that runs edge to edge. */
		flush?: boolean;
		/** A `data-tour` key. */
		tour?: string;
		children: Snippet;
	} = $props();

	const id = $props.id();
</script>

<section class="sec" data-tour={tour}>
	<h3>
		<button
			type="button"
			aria-expanded={open}
			aria-controls="{id}-body"
			onclick={() => (open = !open)}
		>
			<span class="t">{title}</span>
			{#if figure !== undefined}<span class="fig">{figure}</span>{/if}
			<span class="chev" class:open><Icon name="chevron" size={16} /></span>
		</button>
	</h3>
	{#if open}
		<div id="{id}-body" class="body" class:flush transition:expand>
			{@render children()}
		</div>
	{/if}
</section>

<style>
	.sec {
		min-width: 0;
		border-top: 1px solid var(--ln);
	}
	.sec:first-child {
		border-top: 0;
	}
	h3 {
		margin: 0;
	}
	button {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		width: 100%;
		min-height: var(--btn-h);
		padding: 0 var(--s-4);
		border: 0;
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		text-align: left;
		cursor: pointer;
	}
	button:hover {
		background: var(--sf2);
	}
	button:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
	.t {
		flex: 1 1 auto;
		min-width: 0;
	}
	.fig {
		font-family: var(--font-num);
		font-variant-numeric: tabular-nums;
		font-weight: var(--w-semi);
		color: var(--ink2);
	}
	.chev {
		display: inline-flex;
		color: var(--ink3);
		transform: rotate(90deg);
		transition: transform var(--dur-2) var(--ease-out);
	}
	.chev.open {
		transform: rotate(-90deg);
	}
	.body {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		padding: var(--s-1) var(--s-4) var(--s-4);
	}
	.body.flush {
		padding: 0 0 var(--s-2);
		gap: 0;
	}
	@media (prefers-reduced-motion: reduce) {
		.chev {
			transition: none;
		}
	}
</style>
