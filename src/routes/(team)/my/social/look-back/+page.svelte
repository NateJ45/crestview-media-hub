<script lang="ts">
	import LookBackView from '#lib/components/social/LookBackView.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<LookBackView {data} {form} />
