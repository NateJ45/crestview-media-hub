<script lang="ts">
	// Booth links: the screen is the shared BoothLinks component (DESIGN.md "Booth lamps").
	import BoothLinks from '#lib/components/admin/BoothLinks.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<BoothLinks {data} form={form ?? null} />
