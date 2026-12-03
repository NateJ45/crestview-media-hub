<script lang="ts">
	// The glossary editor's preview: every term as the card readers open (ui/Term).
	import Term from '#lib/components/ui/Term.svelte';
	import type { GlossaryTerm } from '#lib/glossary.js';

	let { terms }: { terms: GlossaryTerm[] } = $props();
	const shown = $derived(terms);
</script>

<div class="pv">
	<p class="pv-lede">Tap or hover a word to see its card.</p>
	<ul class="pv-list">
		{#each shown as t (t.id)}
			<li><Term term={t} text={t.term} /></li>
		{/each}
	</ul>
</div>

<style>
	.pv {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		padding: var(--s-4);
		font-size: var(--t-base);
	}
	.pv-lede {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.pv-list {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2) var(--s-5);
		margin: 0;
		padding: 0;
		list-style: none;
	}
</style>
