<script lang="ts">
	// The early warning about the coming day's order (worship-watch.ts), as the quiet note at the
	// top of the service page's Files (it was /admin/worship): a calm card in the accent, never the red of a fault (docs/DESIGN.md
	// "The early warning about the order").
	import Icon from '#lib/components/Icon.svelte';

	let { alerts }: { alerts: { title: string; detail: string }[] } = $props();
</script>

{#if alerts.length}
	<ul class="watch" aria-label="To check before Sunday">
		{#each alerts as a, i (i)}
			<li>
				<Icon name="book" size={18} stroke={2.2} />
				<span><strong>{a.title}.</strong> {a.detail}</span>
			</li>
		{/each}
	</ul>
{/if}

<style>
	.watch {
		display: grid;
		gap: var(--s-2);
		margin: 0 0 var(--s-4);
		padding: var(--s-3) var(--s-4);
		list-style: none;
		border: 1px solid var(--ln);
		border-left: 3px solid var(--acc);
		border-radius: var(--r-sm);
		background: var(--sf);
		color: var(--ink2);
	}
	.watch li {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: var(--s-2);
		align-items: start;
	}
	.watch :global(svg) {
		margin-top: var(--s-1);
		color: var(--acc);
	}
	.watch strong {
		color: var(--ink);
	}
</style>
