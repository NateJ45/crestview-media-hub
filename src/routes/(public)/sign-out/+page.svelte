<script lang="ts">
	// Signing out, on the same stage as signing in: one question, or the plain fact that it is done.
	import { page } from '$app/state';
	import Seo from '#lib/components/Seo.svelte';
	import SignInStage from '#lib/components/signin/SignInStage.svelte';
	import { Button } from '#lib/components/ui/index.js';
	import { clearAllDrafts } from '#lib/form-draft.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	// A plain post on purpose: signing out reloads the page, so nothing signed-in stays in
	// memory. The button still shows busy and cannot be pressed twice.
	let leaving = $state(false);
	// The person's real home (hub-home.ts), never a page that bounces them.
	const home = $derived((page.data.hubHome as string | null | undefined) ?? '/my');
	// Unsent words kept on this device go with the sign-in (form-draft.ts).
	$effect(() => {
		if (!data.signedIn) clearAllDrafts();
	});
</script>

<Seo title="Sign out" noindex />

{#if data.signedIn}
	<SignInStage title="Sign out?" lede="You can sign in again any time with a code by email.">
		<form method="POST" class="si-actions" onsubmit={() => (leaving = true)}>
			<Button type="submit" size="lg" busy={leaving}>Sign out</Button>
			<Button href={home} variant="secondary" size="lg">Stay signed in</Button>
		</form>
	</SignInStage>
{:else}
	<SignInStage
		title={data.done ? "You're signed out" : "You're not signed in"}
		lede={data.done
			? 'This device is no longer signed in to the hub. See you on Sunday.'
			: 'Nobody is signed in to the hub on this device.'}
	>
		<div class="si-actions">
			<Button href="/" size="lg">Back to home</Button>
			<Button href="/sign-in" variant="secondary" size="lg">
				{data.done ? 'Sign in again' : 'Sign in'}
			</Button>
		</div>
	</SignInStage>
{/if}
