<script lang="ts">
	// "Some questions are being checked": one calm line, neutral on purpose (not a warning).
	// Shown while any question in the course has not been checked by a person yet.
	import Icon from '#lib/components/Icon.svelte';
	let { show = true }: { show?: boolean } = $props();
</script>

{#if show}
	<p class="checking"><Icon name="info" size={16} /> Some questions are being checked.</p>
{/if}

<style>
	.checking {
		margin: 0;
		display: flex;
		align-items: center;
		gap: var(--s-2);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
