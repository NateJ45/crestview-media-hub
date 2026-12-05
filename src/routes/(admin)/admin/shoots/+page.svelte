<script lang="ts">
	// Shoots for leaders (docs/REFERENCE.md "Shoot board"); the page is ShootList.
	import ShootList from '#lib/components/content/ShootList.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<ShootList {data} {form} />
