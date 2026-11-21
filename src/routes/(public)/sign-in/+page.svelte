<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import { onMount } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { Button, Card, Field, PageHeader } from '#lib/components/ui/index.js';
	import { coordinatorList } from '#lib/content/involved.js';
	import { authClient, passkeysWork } from '#lib/auth-client.js';
	import { rise } from '#lib/motion.js';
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

	const steps = [
		'Type your email and press the button.',
		'Open the email from the Media Team and tap the link. It works for 20 minutes.',
		'You stay signed in on this device for months.'
	];
</script>

<Seo title="Sign in" noindex />

<div class="page-wrap">
	<PageHeader title="Sign in" lede="For people on the Media Team rota. No password to remember." />

	<div class="grid-main">
		<Card pad="lg" label="Sign in by email">
			<h2 class="card-h">We'll email you a link</h2>
			{#if data.linkProblem}
				<p class="note-bad" role="alert" transition:rise>
					That sign-in link has expired or was already used. Type your email again for a new one.
				</p>
			{/if}
			{#if form?.problem}
				<p class="note-bad" role="alert" transition:rise>{form.problem}</p>
			{/if}
			<form method="POST" onsubmit={() => (sending = true)} class="form">
				<input type="hidden" name="next" value={data.next} />
				<Field
					label="Your email address"
					id="email"
					name="email"
					type="email"
					inputmode="email"
					autocomplete="email"
					autocapitalize="off"
					spellcheck="false"
					required
					hint="Use the email the rota emails go to."
					error={form?.problem}
					bind:value={email}
				/>
				<Button type="submit" size="lg" full icon="mail" disabled={sending}>
					{sending ? 'Sending…' : 'Email me a sign-in link'}
				</Button>
			</form>

			{#if canPasskey}
				<div class="or" aria-hidden="true"><span>or</span></div>
				<Button variant="secondary" size="lg" full icon="user" onclick={withPasskey}>
					Sign in with face or fingerprint
				</Button>
				{#if passkeyProblem}
					<p class="note-bad" role="alert" transition:rise>{passkeyProblem}</p>
				{/if}
			{/if}
		</Card>

		<div class="side">
			<Card tone="tint" label="How it works">
				<h2 class="card-h small">How it works</h2>
				<ol class="steps">
					{#each steps as s, i (s)}
						<li><span class="n" aria-hidden="true">{i + 1}</span><span>{s}</span></li>
					{/each}
				</ol>
				<p class="help">
					The email never comes? Ask a coordinator: {coordinatorList()}.
				</p>
			</Card>
			<Card href="/get-involved">
				<p class="new-h">Not on the team yet?</p>
				<p class="help">See what the jobs are and how to try a Sunday.</p>
				<span class="new-link">How to get involved<Icon name="arrow-right" size={20} /></span>
			</Card>
		</div>
	</div>
</div>

<style>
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
	.form {
		display: grid;
		gap: var(--s-5);
	}
	.or {
		display: flex;
		align-items: center;
		gap: var(--s-3);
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
	.side {
		display: grid;
		gap: var(--s-4);
	}
	.steps {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-3);
	}
	.steps li {
		display: grid;
		grid-template-columns: 32px minmax(0, 1fr);
		gap: var(--s-3);
		align-items: start;
		line-height: 1.5;
	}
	.n {
		display: grid;
		place-items: center;
		width: 32px;
		height: 32px;
		border-radius: var(--r-pill);
		background: var(--acc);
		color: var(--sf);
		font-size: var(--t-sm);
		font-weight: 700;
	}
	.help {
		line-height: 1.5;
		color: var(--ink2);
	}
	.new-h {
		font-weight: 700;
		font-size: var(--t-md);
		color: var(--ink);
	}
	.new-link {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		font-weight: 700;
		color: var(--acc);
	}
	.new-link :global(svg) {
		transition: transform var(--dur-2) var(--ease-out);
	}
	@media (hover: hover) {
		.side :global(a:hover .new-link svg) {
			transform: translateX(3px);
		}
	}
</style>
