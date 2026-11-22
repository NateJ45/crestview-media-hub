<script lang="ts">
	// The "Try a Sunday" form (TryForm) with words beside it: on the home page, or as the
	// /try page itself (which also shows the form's last answer and the job from the link).
	import type { LiveData, TryFormBlock } from '#lib/blocks/types.js';
	import TryFormHome from './parts/TryFormHome.svelte';
	import TryFormPage from './parts/TryFormPage.svelte';

	let {
		block,
		form,
		job
	}: { block: TryFormBlock; form?: LiveData['form']; job?: LiveData['job'] } = $props();
</script>

{#if block.variant === 'page'}
	<TryFormPage {block} {form} {job} />
{:else}
	<TryFormHome {block} />
{/if}
