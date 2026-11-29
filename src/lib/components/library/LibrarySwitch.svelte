<script lang="ts">
	// The two views inside the Guides tab: the guides, and the document library. Not a sixth
	// Academy tab (five is the most): a pair of chips under the tabs. `admin` for the
	// coordinator side. Render it only for someone with library.read (library.manage for admin).
	import FilterChip from './FilterChip.svelte';

	let { current, admin = false }: { current: 'guides' | 'documents'; admin?: boolean } = $props();
	const base = $derived(admin ? '/admin/wiki' : '/wiki');
</script>

<nav class="switch" aria-label="Guides or documents">
	<FilterChip label="Guides" href={base} selected={current === 'guides'} />
	<FilterChip
		label="Documents and manuals"
		href="{base}/library"
		selected={current === 'documents'}
	/>
</nav>

<style>
	.switch {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin-bottom: var(--s-4);
	}
</style>
