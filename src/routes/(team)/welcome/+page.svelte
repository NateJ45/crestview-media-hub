<script lang="ts">
	import { onMount } from 'svelte';
	import PageIntro from '#lib/components/PageIntro.svelte';
	import { authClient, passkeysWork } from '#lib/auth-client.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let canPasskey = $state<boolean | null>(null);
	let busy = $state(false);
	let problem = $state('');
	let done = $state(false);
	onMount(async () => (canPasskey = await passkeysWork()));

	async function enrol() {
		busy = true;
		problem = '';
		const res = await authClient.passkey.addPasskey({ name: 'Media hub' });
		busy = false;
		if (res?.error) {
			problem = 'That did not finish. You can try again, or carry on and use the email link.';
			return;
		}
		done = true;
	}
</script>

<svelte:head><title>Welcome · Crestview Media Team</title></svelte:head>

<PageIntro title="You're signed in, {data.rota}" lede="You will stay signed in on this device." />

<div class="page-wrap">
	<div class="acct-grid">
		<section class="acct-card" aria-labelledby="faster">
			{#if done}
				<h2 id="faster">All set</h2>
				<p class="note-good" role="status">
					Next time, tap "Sign in with face or fingerprint" on the sign-in page.
				</p>
				<a class="tap btn-main" href={data.next}>Carry on</a>
			{:else if canPasskey === false}
				<h2 id="faster">Welcome</h2>
				<p>When you need to sign in again, we'll email you a fresh link.</p>
				<a class="tap btn-main" href={data.next}>Carry on</a>
			{:else}
				<h2 id="faster">Sign in faster next time?</h2>
				<p>
					Your phone or computer can remember you, so next time you use your face, fingerprint or
					screen lock instead of waiting for an email. Nothing about your face or fingerprint is
					sent to us.
				</p>
				<button class="tap btn-main" type="button" onclick={enrol} disabled={busy || !canPasskey}>
					{busy ? 'Waiting for your device…' : 'Use face or fingerprint next time'}
				</button>
				{#if problem}<p class="note-bad" role="alert">{problem}</p>{/if}
				<a class="tap btn-quiet" href={data.next}>Not now</a>
			{/if}
		</section>
		<aside class="acct-card" aria-labelledby="why">
			<h2 id="why">Good to know</h2>
			<ul>
				<li>You can skip this. The email link always works.</li>
				<li>Shared or church computer? Choose "Not now" and sign out when you're done.</li>
			</ul>
		</aside>
	</div>
</div>
