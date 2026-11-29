<script lang="ts">
	// The originals behind a guide, under the article.
	import { Card } from '#lib/components/ui/index.js';
	import type { LibraryCard } from '#lib/library.js';
	import DocRows from './DocRows.svelte';

	let { docs }: { docs: LibraryCard[] } = $props();
</script>

{#if docs.length}
	<section class="sources">
		<Card title="Source documents" sem="library" pad="flush">
			<DocRows {docs} />
		</Card>
	</section>
{/if}

<style>
	.sources {
		margin-top: var(--s-6);
	}
</style>
