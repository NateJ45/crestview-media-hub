<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import { Button, Card, PageHeader } from '#lib/components/ui/index.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	// A plain post on purpose: signing out reloads the page, so nothing signed-in stays in
	// memory. The button still shows busy and cannot be pressed twice.
	let leaving = $state(false);
</script>

<Seo title="Sign out" noindex />

<div class="page-wrap">
	<PageHeader
		title={data.signedIn ? 'Sign out' : "You're signed out"}
		lede={data.signedIn ? 'Sign out of the Media hub on this device.' : 'See you on Sunday.'}
	/>

	<div class="grid-main">
		<Card pad="lg" label={data.signedIn ? 'Sign out now?' : 'Signed out'}>
			{#if data.signedIn}
				<h2 class="card-h">Sign out now?</h2>
				<p class="help">You can sign in again any time with the email link.</p>
				<form method="POST" class="acts" onsubmit={() => (leaving = true)}>
					<Button type="submit" size="lg" full busy={leaving}>Sign out</Button>
					<Button href="/my" variant="secondary" size="lg" full>Stay signed in</Button>
				</form>
			{:else}
				<h2 class="card-h">{data.done ? 'Done' : 'Not signed in'}</h2>
				<p class="help">This device is no longer signed in to the Media hub.</p>
				<div class="acts">
					<Button href="/" size="lg" full>Back to the hub home</Button>
					<Button href="/sign-in" variant="secondary" size="lg" full>Sign in again</Button>
				</div>
			{/if}
		</Card>
	</div>
</div>

<style>
	.card-h {
		font-family: var(--serif);
		font-weight: var(--w-semi);
		font-size: var(--t-lg);
	}
	.help {
		line-height: var(--lh-body);
		color: var(--ink2);
	}
	.acts {
		display: grid;
		gap: var(--s-3);
	}
	@media (min-width: 640px) {
		.acts {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
