<script lang="ts">
	import PanicList from '#lib/components/panic/PanicList.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<PanicList cards={data.cards} message={form && 'message' in form ? String(form.message) : null} />
