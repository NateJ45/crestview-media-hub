<script lang="ts">
	import ReviewList from '#lib/components/social/ReviewList.svelte';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
</script>

<ReviewList {data} {form} />
