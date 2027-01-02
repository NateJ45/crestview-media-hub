<script lang="ts">
	// Stop (or start again) one kind of hub email: one question, one button.
	import GoNotice from '#lib/components/go/GoNotice.svelte';
	import GoPage from '#lib/components/go/GoPage.svelte';
	import { Button } from '#lib/components/ui/index.js';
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

{#if data.state === 'bad'}
	<GoNotice
		title="This link does not work"
		body="It may have been copied only in part. Open the link from the email again, or ask a leader."
		action={{ label: 'Sign in to change your emails', href: '/sign-in?next=/my/settings' }}
	/>
{:else}
	<GoPage
		prompt={false}
		done={stopped}
		answered={!!form}
		title={stopped ? `You have stopped ${data.what}` : `Stop ${data.what}?`}
		lede={stopped
			? 'Sign-in emails still come when you ask for them. Changed your mind? Start again here at any time.'
			: 'Everything stays in the hub, and you can start again here at any time.'}
	>
		{#if problem}<p class="note-bad" role="alert">{problem}</p>{/if}
		<form method="POST" action={stopped ? '?/start' : '?/stop'} use:busyEnhance={{ busy }}>
			<Button
				type="submit"
				size="lg"
				variant={stopped ? 'secondary' : 'primary'}
				busy={saving}
			>
				{stopped ? `Start ${data.what} again` : `Stop ${data.what}`}
			</Button>
		</form>
	</GoPage>
{/if}
