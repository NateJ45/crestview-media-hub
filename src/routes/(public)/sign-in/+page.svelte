<script lang="ts">
	import { onMount } from 'svelte';
	import PageIntro from '#lib/components/PageIntro.svelte';
	import { coordinatorList } from '#lib/content/involved.js';
	import { authClient, passkeysWork } from '#lib/auth-client.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let canPasskey = $state(false);
	let sending = $state(false);
	// Bound, so the field keeps what was typed when the page re-renders on submit.
	let email = $state('');
	$effect.pre(() => {
		if (form?.email !== undefined) email = form.email;
	});
	let passkeyProblem = $state('');
	onMount(async () => (canPasskey = await passkeysWork()));

	async function withPasskey() {
		passkeyProblem = '';
		const res = await authClient.signIn.passkey();
		if (res?.error) {
			passkeyProblem =
				'That did not work. Use the email link instead, then set up face or fingerprint again.';
			return;
		}
		location.href = data.next;
	}
</script>

<svelte:head><title>Sign in · Crestview Media Team</title></svelte:head>

<PageIntro title="Sign in" lede="For people on the Media Team rota." />

<div class="page-wrap">
	<div class="acct-grid">
		<section class="acct-card" aria-labelledby="by-email">
			<h2 id="by-email">We'll email you a link</h2>
			{#if data.linkProblem}
				<p class="note-bad" role="alert">
					That sign-in link has expired or was already used. Type your email again for a new one.
				</p>
			{/if}
			<form method="POST" onsubmit={() => (sending = true)} class="stack">
				<input type="hidden" name="next" value={data.next} />
				<label class="field-label" for="email">Your email address</label>
				<input
					class="field-input"
					id="email"
					name="email"
					type="email"
					inputmode="email"
					autocomplete="email"
					autocapitalize="off"
					spellcheck="false"
					required
					bind:value={email}
					aria-invalid={form?.problem ? 'true' : undefined}
					aria-describedby={form?.problem ? 'email-problem' : 'email-help'}
				/>
				{#if form?.problem}
					<p class="note-bad" id="email-problem" role="alert">{form.problem}</p>
				{:else}
					<p class="help" id="email-help">Use the email the rota emails go to.</p>
				{/if}
				<button class="tap btn-main" type="submit" disabled={sending}>
					{sending ? 'Sending…' : 'Email me a sign-in link'}
				</button>
			</form>

			{#if canPasskey}
				<div class="or" aria-hidden="true"><span>or</span></div>
				<button class="tap btn-quiet" type="button" onclick={withPasskey}>
					Sign in with face or fingerprint
				</button>
				{#if passkeyProblem}<p class="note-bad" role="alert">{passkeyProblem}</p>{/if}
			{/if}
		</section>

		<aside class="acct-card" aria-labelledby="how">
			<h2 id="how">How it works</h2>
			<ol>
				<li>Type your email and press the button.</li>
				<li>Open the email from the Media Team and tap the link. It works for 20 minutes.</li>
				<li>You stay signed in on this device for months.</li>
			</ol>
			<p>
				No password to remember. Not on the rota yet, or the email never comes? Ask a coordinator:
				{coordinatorList()}.
			</p>
		</aside>
	</div>
</div>

<style>
	.stack {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.help {
		color: var(--ink3);
		font-size: 17px;
	}
	.or {
		display: flex;
		align-items: center;
		gap: 12px;
		color: var(--ink3);
		font-size: 16px;
	}
	.or::before,
	.or::after {
		content: '';
		flex: 1;
		border-top: 1px solid var(--ln);
	}
</style>
