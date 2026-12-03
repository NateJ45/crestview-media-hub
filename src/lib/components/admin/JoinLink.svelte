<script lang="ts">
	// "Copy join link": the real joining step is the Google Form, and coordinators paste its
	// link into their own email or text. Nothing is sent from here.
	import { Button, Menu } from '#lib/components/ui/index.js';
	import { page } from '$app/state';
	import { toast } from '#lib/toast.svelte.js';

	let {
		variant = 'secondary',
		menu = false
	}: {
		variant?: 'primary' | 'secondary';
		/** A phone header: the link sits in a More menu instead of a worded button. */
		menu?: boolean;
	} = $props();

	async function copy() {
		try {
			await navigator.clipboard.writeText(page.data.settings.joinFormUrl);
			toast.show({
				message: 'Join form link copied. Paste it into your email or text.',
				tone: 'ok'
			});
		} catch {
			window.prompt('Copy the join form link', page.data.settings.joinFormUrl);
		}
	}
</script>

{#if menu}
	<span data-tour="join-link">
		<Menu icon="more" label="More" items={[{ label: 'Copy join link', onselect: copy }]} />
	</span>
{:else}
	<Button data-tour="join-link" {variant} size="sm" icon="link" onclick={copy}>
		Copy join link
	</Button>
{/if}
