<script lang="ts">
	// A checklist to read, opened from a search result for one of its steps. Ticking stays on
	// your own checklist below. Each step has the id a result points at.
	import { serviceName, jobName } from '#lib/catalog.js';
	import type { Checklist } from '#lib/rota-types.js';
	import Button from '../ui/Button.svelte';
	import Card from '../ui/Card.svelte';

	let { list }: { list: Checklist } = $props();
</script>

<Card title="{serviceName(list.service)} {jobName(list.role)} checklist" sem="checklists" level={2}>
	<p>To read. Your own ticks are on your checklist below.</p>
	<ol>
		{#each list.steps as step, i (i)}
			<li id="step-{list.ids?.[i] ?? i}">{step}</li>
		{/each}
	</ol>
	<div><Button href="/my/checklist" variant="quiet">Close this list</Button></div>
</Card>

<style>
	ol {
		margin: var(--s-2) 0;
		padding-left: var(--s-6);
		columns: 2 18rem;
		column-gap: var(--s-6);
	}
	li {
		padding: var(--s-2);
		break-inside: avoid;
	}
</style>
