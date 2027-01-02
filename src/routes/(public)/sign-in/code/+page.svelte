<script lang="ts">
	import { page } from '$app/state';
	// Step two of signing in: six big boxes for the code from the email, or the email's link, on
	// the same quiet stage as step one (round 2, SignInStage), with the step dots at 2 of 2. The
	// wording still says "if ... is on the rota": it never tells who is.
	import Seo from '#lib/components/Seo.svelte';
	import CodeInput from '#lib/components/CodeInput.svelte';
	import InAppNote from '#lib/components/pwa/InAppNote.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { Button } from '#lib/components/ui/index.js';
	import SignInStage from '#lib/components/signin/SignInStage.svelte';
	import { coordinatorList } from '#lib/content/involved.js';
	import { rise } from '#lib/motion.js';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let checking = $state(false);
	let resending = $state(false);
	const problem = $derived(form && 'problem' in form ? form.problem : null);
	const resent = $derived(Boolean(form && 'resent' in form && form.resent));
</script>

<Seo title="Type your code" noindex />

<SignInStage
	step={2}
	title="Check your email"
	lede={data.forChild
		? "If that guardian's email and first name match someone on a team, we've sent a sign-in email to the guardian with a code and a link."
		: `If ${data.email} is on a Crestview team or church staff, we've sent a sign-in email with a code and a link.`}
>
	<form
		method="POST"
		action="?/code"
		class="form"
		use:busyEnhance={{ busy: (b) => (checking = b), reset: false }}
		aria-describedby="code-help"
	>
		<div class="head">
			<label class="code-l" for="code">Type the code from the email</label>
			<p class="help" id="code-help">It is 6 numbers and works for 10 minutes, once.</p>
		</div>
		<InAppNote />
		{#if problem}
			<p class="si-note" role="alert" id="code-err" transition:rise>{problem}</p>
		{/if}
		{#if resent}
			<p class="si-note good" role="status" transition:rise>
				A new email is on its way. Use the code in the newest one.
			</p>
		{/if}
		<CodeInput
			id="code"
			label="6-digit code"
			error={problem}
			describedby={problem ? 'code-help code-err' : 'code-help'}
		/>
		{#if data.shared}
			<p class="shared">
				<Icon name="info" size={20} />
				<span>Shared computer: you'll be signed out when you close the browser.</span>
			</p>
		{:else}
			<p class="help">You'll stay signed in on this device.</p>
		{/if}
		<div class="si-actions">
			<Button type="submit" size="lg" icon="check" busy={checking}>
				<span aria-live="polite">{checking ? 'Checking…' : 'Sign in'}</span>
			</Button>
			<Button href="/sign-in/check-email" variant="secondary" size="lg" iconEnd="arrow-right">
				I'll use the link instead
			</Button>
		</div>
	</form>

	{#snippet after()}
		<div class="none">
			<p>
				<strong>No email yet?</strong> It can take a minute. Look in your junk or spam folder too, for
				an email from Crestview Media &amp; Worship.
			</p>
			<form
				method="POST"
				action="?/resend"
				use:busyEnhance={{ busy: (b) => (resending = b), reset: false }}
			>
				<Button type="submit" variant="secondary" icon="mail" busy={resending}>
					Send me a new email
				</Button>
			</form>
		</div>
		<p>
			<a href="/sign-in">Use a different email</a>. Still stuck? Ask a leader: {coordinatorList(
				page.data.coordinators
			)}.
		</p>
	{/snippet}
</SignInStage>

<style>
	.form {
		display: grid;
		gap: var(--s-5);
	}
	.head {
		display: grid;
		gap: var(--s-2);
	}
	.code-l {
		/* A label, not a second headline: the title above already says "Check your email". */
		font-size: var(--t-lg);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
		color: var(--pub-on-stage);
	}
	.help {
		line-height: var(--lh-body);
		color: var(--pub-quiet-on-stage);
	}
	.shared {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		color: var(--pub-quiet-on-stage);
	}
	.shared :global(svg) {
		flex: none;
		color: var(--pub-on-stage);
	}
	.none {
		display: grid;
		gap: var(--s-3);
		justify-items: start;
	}
	.none strong {
		color: var(--pub-on-stage);
	}
</style>
