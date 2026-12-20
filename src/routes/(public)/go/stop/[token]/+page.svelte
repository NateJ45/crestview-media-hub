<script lang="ts">
	// Stop (or start again) one kind of hub email. One card, one button: the choice is the page.
	import GoPage from '#lib/components/go/GoPage.svelte';
	import { Button, Card, EmptyState } from '#lib/components/ui/index.js';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let saving = $state(false);
	const busy = (v: boolean) => (saving = v);
	const problem = $derived(form && 'message' in form ? String(form.message) : null);
	const stopped = $derived(
		form && 'done' in form ? form.done === 'stopped' : data.state === 'ok' && data.stopped
	);
</script>

<svelte:head><title>Email settings · Crestview Media &amp; Worship</title></svelte:head>

<GoPage prompt={false}>
	{#if data.state === 'bad'}
		<Card pad="lg" label="This link does not work">
			<EmptyState art={null} title="This link does not work" icon="mail">
				It may have been copied only in part. Open the link from the email again, or ask a leader.
			</EmptyState>
		</Card>
	{:else}
		<Card pad="lg" label={stopped ? 'Stopped' : 'Stop these emails'}>
			<EmptyState title={stopped ? 'Stopped' : `Stop ${data.what}?`} icon="mail">
				{#if stopped}
					You will not get {data.what} any more. Sign-in emails still come when you ask for them.
				{:else}
					You will not get {data.what} by email. Everything stays in the hub, and you can start again
					here at any time.
				{/if}
				{#if problem}<br /><strong role="alert">{problem}</strong>{/if}
				{#snippet action()}
					<form method="POST" action={stopped ? '?/start' : '?/stop'} use:busyEnhance={{ busy }}>
						<Button
							type="submit"
							size="lg"
							full
							variant={stopped ? 'quiet' : undefined}
							busy={saving}
						>
							{stopped ? `Start ${data.what} again` : `Stop ${data.what}`}
						</Button>
					</form>
				{/snippet}
			</EmptyState>
		</Card>
	{/if}
</GoPage>
