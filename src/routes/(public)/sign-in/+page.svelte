<script lang="ts">
	// Sign in, step one (round 2: the public display style, SignInStage). The rules are the same
	// as before: one email field (bound, so a re-render keeps what was typed), the shared-computer
	// tick, the passkey button where passkeys work, and the next screen is always the code screen
	// whatever the address, so the page never says who is on the Roster. The Turnstile check
	// (docs/REFERENCE.md "Bot check (Turnstile)") starts on load and holds the post until it has a token.
	import { page } from '$app/state';
	import Seo from '#lib/components/Seo.svelte';
	import { onMount } from 'svelte';
	import { Button } from '#lib/components/ui/index.js';
	import EmailField from '#lib/components/signin/EmailField.svelte';
	import SharedTick from '#lib/components/signin/SharedTick.svelte';
	import SignInStage from '#lib/components/signin/SignInStage.svelte';
	import { coordinatorList } from '#lib/content/involved.js';
	import { authClient, passkeysWork } from '#lib/auth-client.js';
	import { SHARED_HEADER } from '#lib/shared-computer.js';
	import { rise } from '#lib/motion.js';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import Turnstile from '#lib/components/public/Turnstile.svelte';
	import { CHECK_STUCK, waitForCheck } from '#lib/components/public/turnstile-script.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let canPasskey = $state(false);
	let sending = $state(false);
	let checking = $state(false);
	// Cloudflare wants a tick in its box before the code can go: the button says so, not "Sending".
	let asking = $state(false);
	let stuck = $state(false);
	let check: Turnstile | undefined = $state();
	const beforeSend = waitForCheck(
		() => check,
		(b) => (checking = b)
	);
	// Bound, so the field keeps what was typed when the page re-renders on submit.
	let email = $state('');
	let shared = $state(false);
	// "My guardian gets my emails" (docs/REFERENCE.md "Signing in through a guardian"): the email
	// field then holds the guardian's address, beside the child's first name. The next screen is the
	// same whatever is typed.
	let viaGuardian = $state(false);
	let childName = $state('');
	$effect.pre(() => {
		if (form?.email !== undefined) email = form.email;
		if (form?.shared !== undefined) shared = form.shared;
		if (form && 'via' in form) viaGuardian = form.via === 'guardian';
		if (form && 'child' in form && typeof form.child === 'string') childName = form.child;
	});
	let passkeyProblem = $state('');
	onMount(async () => {
		// A mouse or trackpad: the cursor goes straight to the email. Not on a phone, where it
		// would only throw the keyboard up over the page.
		if (matchMedia('(pointer: fine)').matches) document.getElementById('email')?.focus();
		canPasskey = await passkeysWork();
	});

	async function withPasskey() {
		passkeyProblem = '';
		// "This is a shared computer" counts for a passkey too: a 12-hour session that ends with
		// the browser (auth.ts, sharedComputer).
		const res = await authClient.signIn.passkey(
			shared ? { fetchOptions: { headers: { [SHARED_HEADER]: '1' } } } : undefined
		);
		if (res?.error) {
			passkeyProblem =
				'That did not work. Use the email link instead, then set up face or fingerprint again.';
			return;
		}
		location.href = data.next;
	}
</script>

<Seo title="Sign in" noindex />

<SignInStage
	step={1}
	title="Team sign in"
	lede="For people on a Crestview team or church staff. No password: we email you a code."
>
	<form
		method="POST"
		class="form"
		novalidate
		use:busyEnhance={{
			busy: (b) => (sending = b),
			reset: false,
			before: beforeSend,
			after: () => check?.reset()
		}}
	>
		<input type="hidden" name="next" value={data.next} />
		{#if data.linkProblem}
			<p class="si-note" role="alert" transition:rise>
				That sign-in link has expired or was already used. Type your email again for a new one.
			</p>
		{/if}
		{#if viaGuardian}
			<EmailField
				bind:value={email}
				problem={form?.problem ?? null}
				label="Your guardian's email address"
				hint="The address your guardian uses for your rota emails. The sign-in email goes to them."
			/>
			<EmailField
				bind:value={childName}
				id="child"
				name="child"
				type="text"
				autocomplete="given-name"
				label="Your first name"
				hint="The way it is on the rota."
				placeholder="Sam"
			/>
		{:else}
			<EmailField bind:value={email} problem={form?.problem ?? null} />
		{/if}
		<SharedTick bind:checked={shared} />
		<Turnstile bind:this={check} bind:asking bind:stuck action="signin" eager />
		{#if stuck}
			<p class="si-note" role="alert" transition:rise>{CHECK_STUCK}</p>
		{/if}
		<div class="si-actions">
			<Button type="submit" size="lg" iconEnd="arrow-right" busy={sending || checking}>
				{checking && asking
					? 'Tick the box above to send'
					: sending || checking
						? 'Sending…'
						: 'Email me a code'}
			</Button>
			{#if canPasskey && !viaGuardian}
				<Button variant="secondary" size="lg" icon="user" onclick={withPasskey}>
					Use face or fingerprint
				</Button>
			{/if}
		</div>
		{#if passkeyProblem}
			<p class="si-note" role="alert" transition:rise>{passkeyProblem}</p>
		{/if}
		<Button type="button" variant="quiet" onclick={() => (viaGuardian = !viaGuardian)}>
			{viaGuardian ? 'Use my own email instead' : 'My guardian gets my emails'}
		</Button>
	</form>

	{#snippet after()}
		<p>
			The code comes with a link too, and you stay signed in on this device for months unless you
			tick "shared computer".
		</p>
		<p>The email never comes? Ask a leader: {coordinatorList(page.data.coordinators)}.</p>
		<p>Not on the team yet? <a href="/#join">See how to try a Sunday</a>.</p>
		{#if page.data.privacyLive}
			<p><a href="/privacy">What the hub keeps about you</a>.</p>
		{/if}
	{/snippet}
</SignInStage>

<style>
	.form {
		display: grid;
		gap: var(--pub-stack-2);
	}
</style>
