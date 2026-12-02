<script lang="ts">
	import PlaybookView from '#lib/components/social/PlaybookView.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<PlaybookView {data} />
