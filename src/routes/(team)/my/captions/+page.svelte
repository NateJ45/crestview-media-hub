<script lang="ts">
	import CaptionBooth from '#lib/components/captions/CaptionBooth.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<CaptionBooth {data} />
