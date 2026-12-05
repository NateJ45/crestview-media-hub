<script lang="ts">
	import CaptionView from '#lib/components/captions/CaptionView.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<CaptionView mode="obs" token={data.token} />
