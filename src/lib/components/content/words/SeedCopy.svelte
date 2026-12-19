<script lang="ts">
	// "Copy today's words in" for the one page being edited: shown only while the page has no saved
	// copy or is still an untouched older one (the page's load decides, `data.seed`). A plain form post,
	// so the editor opens again on the new copy with its saved time up to date, and the answer comes
	// back as the page's `form`. It copies that one page, word for word; visitors see no change.
	import { page } from '$app/state';
	import { Button } from '#lib/components/ui/index.js';
	import Notice from '../Notice.svelte';

	let { missing }: { missing: boolean } = $props();
	const reply = $derived(page.form as { message?: string } | null);
	const failed = $derived(page.status >= 400);
</script>

<div class="seed">
	{#if reply?.message}<Notice bad={failed}>{reply.message}</Notice>{/if}
	<p>
		{missing
			? 'This page has no saved copy yet. Copy in the words visitors see now to start from them.'
			: 'This page still holds older words. Bring it up to the words visitors see now.'}
	</p>
	<form method="POST" action="?/seed">
		<Button type="submit" variant="secondary">Copy today's words in</Button>
	</form>
</div>

<style>
	.seed {
		display: grid;
		gap: var(--s-3);
		padding: var(--s-3) var(--s-4);
		border-bottom: 1px solid var(--ln);
	}
	p {
		margin: 0;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
</style>
