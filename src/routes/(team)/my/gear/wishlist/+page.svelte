<script lang="ts">
	// The screen lives in the Gear components (page-local CSS and raw controls are budgeted).
	import WishlistView from '#lib/components/gear/WishlistView.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<WishlistView {data} {form} />
