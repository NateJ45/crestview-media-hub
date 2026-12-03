<script lang="ts">
	// The one hint on My Sundays: on a phone, in the browser, after Get set up is done or put
	// away. "Not now" is remembered per person in D1 (first_run) and it never comes back.
	import { onMount } from 'svelte';
	import Button from '../ui/Button.svelte';
	import Card from '../ui/Card.svelte';
	import { device } from '#lib/install.svelte.js';
	import { postAction } from '#lib/forms/enhance.js';
	import { toast } from '#lib/toast.svelte.js';
	import { appear, leave } from '#lib/motion.js';

	let away = $state(false);
	onMount(() => device.start());
	const show = $derived(device.ready && !away && !device.standalone && device.platform !== 'other');

	async function dismiss() {
		away = true;
		try {
			await postAction('/my/get-set-up?/step', { step: 'install-hint' });
		} catch (e) {
			away = false;
			toast.show({ message: (e as Error).message, tone: 'error' });
		}
	}
</script>

{#if show}
	<div in:appear out:leave>
		<Card sem="this-phone" title="Put the hub on your phone">
			{#snippet action()}
				<Button size="sm" variant="quiet" onclick={dismiss}>Not now</Button>
			{/snippet}
			<p>Your Sundays one tap away, full screen.</p>
			<Button size="sm" variant="secondary" href="/my/settings#phone">Show me how</Button>
		</Card>
	</div>
{/if}

<style>
	p {
		margin: 0 0 var(--s-3);
	}
</style>
