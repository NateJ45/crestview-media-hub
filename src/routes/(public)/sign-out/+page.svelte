<script lang="ts">
	import PageIntro from '#lib/components/PageIntro.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Sign out · Crestview Media Team</title></svelte:head>

<PageIntro
	title={data.signedIn ? 'Sign out' : "You're signed out"}
	lede={data.signedIn ? 'Sign out of the Media hub on this device.' : 'See you on Sunday.'}
/>

<div class="page-wrap">
	<div class="acct-grid">
		<section class="acct-card" aria-labelledby="out">
			{#if data.signedIn}
				<h2 id="out">Sign out now?</h2>
				<p>You can sign in again any time with the email link.</p>
				<form method="POST">
					<button class="tap btn-main" type="submit">Sign out</button>
				</form>
				<a class="tap btn-quiet" href="/my">Stay signed in</a>
			{:else}
				<h2 id="out">{data.done ? 'Done' : 'Not signed in'}</h2>
				<p>This device is no longer signed in to the Media hub.</p>
				<a class="tap btn-main" href="/">Back to the hub home</a>
				<a class="tap btn-quiet" href="/sign-in">Sign in again</a>
			{/if}
		</section>
	</div>
</div>
