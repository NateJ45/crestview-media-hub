<script lang="ts">
	// Step two of signing in: six big boxes for the code from the email, or the email's link.
	import Seo from '#lib/components/Seo.svelte';
	import CodeInput from '#lib/components/CodeInput.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { Button, Card, PageHeader } from '#lib/components/ui/index.js';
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

<div class="page-wrap">
	<PageHeader
		title="Check your email"
		lede="If {data.email} is on the Media Team rota, we've sent a sign-in email with a 6-digit code and a link."
	/>

	<div class="grid-main">
		<Card pad="lg" label="Type your code">
			<form
				method="POST"
				action="?/code"
				class="form"
				use:busyEnhance={{ busy: (b) => (checking = b), reset: false }}
				aria-describedby="code-help"
			>
				<div class="head">
					<span class="ic" aria-hidden="true"><Icon name="mail" size={28} /></span>
					<h2 class="card-h"><label for="code">Type the code from the email</label></h2>
				</div>
				<p class="help" id="code-help">It is 6 numbers and works for 10 minutes, once.</p>
				<p class="help in-app">
					Using the app on your home screen? Type the code here: the link in the email opens your
					browser instead.
				</p>
				{#if problem}
					<p class="note-bad" role="alert" id="code-err" transition:rise>{problem}</p>
				{/if}
				{#if resent}
					<p class="note-good" role="status" transition:rise>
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
				{/if}
				<Button type="submit" size="lg" full icon="check" busy={checking}>
					{checking ? 'Checking…' : 'Sign in'}
				</Button>
			</form>
			<div class="or" aria-hidden="true"><span>or</span></div>
			<Button href="/sign-in/check-email" variant="quiet" full iconEnd="arrow-right">
				I'll use the link in the email
			</Button>
		</Card>

		<Card tone="tint" label="No email yet?">
			<h2 class="card-h small">No email yet?</h2>
			<p class="help">
				It can take a minute. Look in your junk or spam folder too, for an email from the Crestview
				Media Team.
			</p>
			<form
				method="POST"
				action="?/resend"
				use:busyEnhance={{ busy: (b) => (resending = b), reset: false }}
			>
				<Button type="submit" variant="secondary" full icon="mail" busy={resending}>
					Send me a new email
				</Button>
			</form>
			<Button href="/sign-in" variant="quiet" full>Use a different email</Button>
			<p class="help">Still stuck? Ask a coordinator: {coordinatorList()}.</p>
		</Card>
	</div>
</div>

<style>
	/* Only in the installed app. */
	.in-app {
		display: none;
	}
	@media (display-mode: standalone) {
		.in-app {
			display: block;
		}
	}
	.form {
		display: grid;
		gap: var(--s-4);
	}
	.head {
		display: flex;
		align-items: center;
		gap: var(--s-3);
	}
	.ic {
		display: grid;
		place-items: center;
		width: 52px;
		height: 52px;
		flex: none;
		border-radius: var(--r-md);
		background: var(--skybg);
		color: var(--sky);
	}
	.card-h {
		font-family: var(--serif);
		font-weight: 600;
		font-size: var(--t-lg);
		line-height: 1.2;
	}
	.card-h.small {
		font-family: var(--sans);
		font-weight: 700;
		font-size: var(--t-md);
	}
	.help {
		line-height: 1.5;
		color: var(--ink2);
	}
	.shared {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		color: var(--ink2);
	}
	.shared :global(svg) {
		flex: none;
		color: var(--sky);
	}
	.or {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		margin: 0;
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	.or::before,
	.or::after {
		content: '';
		flex: 1;
		height: 1px;
		background: var(--ln);
	}
</style>
