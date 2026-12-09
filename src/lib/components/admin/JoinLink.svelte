<script lang="ts" module>
	import { toast as toastModule } from '#lib/toast.svelte.js';

	/** Copy the address of /try on this site, with a toast or a fallback prompt. */
	export async function copyJoinLink() {
		const url = new URL('/try', window.location.origin).href;
		try {
			await navigator.clipboard.writeText(url);
			toastModule.show({
				message: 'Join link copied. Paste it into your email or text.',
				tone: 'ok'
			});
		} catch {
			window.prompt('Copy the join link', url);
		}
	}
</script>

<script lang="ts">
	// "Copy join link": leaders paste the address of /try into their own email or text.
	// Nothing is sent from here.
	import { Button, Menu } from '#lib/components/ui/index.js';

	let {
		variant = 'secondary',
		menu = false
	}: {
		variant?: 'primary' | 'secondary';
		/** A phone header: the link sits in a More menu instead of a worded button. */
		menu?: boolean;
	} = $props();
</script>

{#if menu}
	<span data-tour="join-link">
		<Menu icon="more" label="More" items={[{ label: 'Copy join link', onselect: copyJoinLink }]} />
	</span>
{:else}
	<Button data-tour="join-link" {variant} size="sm" icon="link" onclick={copyJoinLink}>
		Copy join link
	</Button>
{/if}
