<script lang="ts">
	// What a failed in-app form says, in plain words. A "not switched on" answer shows the
	// Google Form as the thing to do instead.
	import { Button } from '#lib/components/ui/index.js';
	import { rise } from '#lib/motion.js';

	let {
		state,
		message,
		fallbackUrl
	}: {
		state: 'off' | 'locked' | 'invalid' | 'error';
		message: string;
		fallbackUrl?: string;
	} = $props();
</script>

<div class="note-bad" role="alert" transition:rise>
	<p>{message}</p>
	{#if state === 'off' && fallbackUrl}
		<p class="act">
			<Button variant="secondary" href={fallbackUrl} iconEnd="arrow-right">Open the form</Button>
		</p>
	{/if}
</div>

<style>
	.act {
		margin-top: var(--s-3);
	}
</style>
