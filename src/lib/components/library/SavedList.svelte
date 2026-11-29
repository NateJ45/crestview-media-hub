<script lang="ts">
	// What the quick add has saved this visit, each with a way to open or finish it.
	import { slide } from 'svelte/transition';
	import Icon from '../Icon.svelte';
	import { prefersReducedMotion } from '#lib/motion.js';

	let { added }: { added: { id: string; title: string; searchable: boolean }[] } = $props();
</script>

{#if added.length}
	<ul class="done" role="status">
		{#each added as a (a.id)}
			<li transition:slide={{ duration: prefersReducedMotion() ? 0 : 200 }}>
				<Icon name="check" size={20} />
				<span>
					Saved <a href="/wiki/library/{a.id}">{a.title}</a>.
					{#if !a.searchable}
						Not searchable inside yet:
						<a href="/admin/wiki/library/{a.id}">type what it says</a>.
					{/if}
				</span>
			</li>
		{/each}
	</ul>
{/if}

<style>
	.done {
		margin: 0 0 var(--gutter);
		padding: var(--s-3) var(--s-4);
		list-style: none;
		border-radius: var(--r-md);
		background: var(--accbg);
	}
	.done li {
		display: flex;
		gap: var(--s-3);
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.done :global(svg) {
		flex: none;
		color: var(--acc);
	}
</style>
