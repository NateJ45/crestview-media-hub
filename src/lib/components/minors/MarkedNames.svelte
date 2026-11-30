<script lang="ts">
	// A list of names (shoot claims, meeting answers) with the under-18 marker beside those who
	// are. `under18` comes only from a `minors.read` load; for anyone else it is empty.
	import Under18Mark from './Under18Mark.svelte';
	import { minorKey } from '#lib/minors.js';

	let {
		people,
		under18 = [],
		lead = '',
		join = ';'
	}: {
		people: { name: string; note?: string }[];
		under18?: string[];
		/** Words before the first name ("Coming:"). */
		lead?: string;
		join?: string;
	} = $props();

	const marked = $derived(new Set(under18.map(minorKey)));
</script>

<span class="names">
	{#if lead}<span>{lead}</span>{/if}
	{#each people as p, i (p.name + i)}
		<span class="one">
			{p.name}{p.note ? ` ${p.note}` : ''}{#if marked.has(minorKey(p.name))}
				<Under18Mark />
			{/if}{i < people.length - 1 ? join : ''}
		</span>
	{/each}
</span>

<style>
	.names {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-2);
	}
	.one {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
	}
</style>
