<script lang="ts">
	// Older pages' title block. It now renders the shared PageHeader inside the page
	// width; new pages use `ui/PageHeader.svelte` directly inside `.page-wrap`.
	import PageHeader from './ui/PageHeader.svelte';

	let { title, lede }: { title: string; lede: string } = $props();
</script>

<div class="intro">
	<PageHeader {title} {lede} />
</div>

<style>
	.intro {
		max-width: var(--page-max);
		margin: 0 auto;
		padding: var(--s-6) var(--gutter) 0;
	}
	@media (min-width: 1024px) {
		.intro {
			padding-top: var(--s-10);
		}
	}
</style>
