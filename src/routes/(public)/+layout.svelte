<script lang="ts">
	import PublicShell from '#lib/components/site/PublicShell.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<PublicShell>{@render children()}</PublicShell>
