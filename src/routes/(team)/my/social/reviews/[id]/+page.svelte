<script lang="ts">
	import ReviewDetail from '#lib/components/social/ReviewDetail.svelte';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
</script>

<ReviewDetail {data} {form} />
