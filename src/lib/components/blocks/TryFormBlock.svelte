<script lang="ts">
	// The "Try a Sunday" form (TryForm) with words beside it: on the home page, as the /try page
	// itself (which also shows the form's last answer and the job from the link), or as the dark
	// closing band (the home page's last section in the public redesign).
	import type { LiveData, TryFormBlock } from '#lib/blocks/types.js';
	import TryFormClosing from './parts/TryFormClosing.svelte';
	import TryFormHome from './parts/TryFormHome.svelte';
	import TryFormPage from './parts/TryFormPage.svelte';

	let {
		block,
		form,
		job,
		shadowSunday = null
	}: {
		block: TryFormBlock;
		form?: LiveData['form'];
		job?: LiveData['job'];
		shadowSunday?: LiveData['shadowSunday'];
	} = $props();
</script>

{#if block.variant === 'page'}
	<TryFormPage {block} {form} {job} {shadowSunday} />
{:else if block.variant === 'closing'}
	<TryFormClosing {block} {form} {job} {shadowSunday} />
{:else}
	<TryFormHome {block} />
{/if}
