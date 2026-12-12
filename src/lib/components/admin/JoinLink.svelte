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
	import { Button } from '#lib/components/ui/index.js';

	let { variant = 'secondary' }: { variant?: 'primary' | 'secondary' } = $props();
</script>

<Button data-tour="join-link" {variant} size="sm" icon="link" onclick={copyJoinLink}>
	Copy join link
</Button>
