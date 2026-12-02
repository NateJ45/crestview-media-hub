<script lang="ts">
	import FormatsView from '#lib/components/social/FormatsView.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<FormatsView {data} {form} />
