<script lang="ts">
	import { page } from '$app/state';
	import Seo from '#lib/components/Seo.svelte';
	import { onMount } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { Button, Card, Field, PageHeader } from '#lib/components/ui/index.js';
	import { coordinatorList } from '#lib/content/involved.js';
	import { authClient, passkeysWork } from '#lib/auth-client.js';
	import { rise } from '#lib/motion.js';
	import { busyEnhance } from '#lib/forms/enhance.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let canPasskey = $state(false);
	let sending = $state(false);
	// Bound, so the field keeps what was typed when the page re-renders on submit.
	let email = $state('');
	let shared = $state(false);
	$effect.pre(() => {
		if (form?.email !== undefined) email = form.email;
		if (form?.shared !== undefined) shared = form.shared;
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
		'We email you a 6-digit code and a link. Type the code here, or tap the link.',
		'You stay signed in on this device for months, unless you tick "shared computer".'
	];
</script>

<Seo title="Sign in" noindex />

<div class="page-wrap">
	<PageHeader title="Sign in" lede="For people on the Media Team rota. No password to remember." />

	<div class="grid-main">
		<Card pad="lg" label="Sign in by email">
			<h2 class="card-h">We'll email you a code</h2>
			{#if data.linkProblem}
				<p class="note-bad" role="alert" transition:rise>
					That sign-in link has expired or was already used. Type your email again for a new one.
				</p>
			{/if}
			{#if form?.problem}
				<p class="note-bad" role="alert" transition:rise>{form.problem}</p>
			{/if}
			<form
				method="POST"
				class="form"
				use:busyEnhance={{ busy: (b) => (sending = b), reset: false }}
			>
				<input type="hidden" name="next" value={data.next} />
				<Field
					label="Your email address"
					id="email"
					name="email"
					type="email"
					inputmode="email"
					autocomplete="email"
					placeholder="you@example.com"
					autocapitalize="off"
					spellcheck="false"
					required
					hint="Use the email the rota emails go to."
					error={form?.problem}
					bind:value={email}
				/>
				<label class="chk tap">
					<input type="checkbox" name="shared" value="yes" bind:checked={shared} />
					<span class="box" aria-hidden="true"><Icon name="check" size={20} stroke={3} /></span>
					<span class="chk-words">
						<span class="chk-title">This is a shared computer</span>
						<span class="chk-hint">
							At church or a library. You'll be signed out when the browser closes.
						</span>
					</span>
				</label>
				<Button type="submit" size="lg" full icon="mail" busy={sending}>
					{sending ? 'Sending…' : 'Email me a sign-in code'}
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
					The email never comes? Ask a coordinator: {coordinatorList(page.data.coordinators)}.
				</p>
			</Card>
			<Card href="/#join">
				<p class="new-h">Not on the team yet?</p>
				<p class="help">See what the jobs are and how to try a Sunday.</p>
				<span class="new-link">How to try a Sunday<Icon name="arrow-right" size={20} /></span>
			</Card>
		</div>
	</div>
</div>

<style>
	.card-h {
		font-family: var(--sans);
		font-weight: 700;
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
	.chk {
		position: relative;
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--btn-h);
		padding: var(--s-3) var(--s-4) var(--s-3) var(--s-3);
		border-radius: var(--r-md);
		background: var(--sf);
		box-shadow: inset 0 0 0 2px var(--ln2);
		cursor: pointer;
		transition:
			background-color var(--dur-1) var(--press),
			box-shadow var(--dur-1) var(--press);
	}
	.chk input {
		position: absolute;
		opacity: 0;
		inset: 0;
		margin: 0;
		cursor: pointer;
	}
	.chk .box {
		flex: none;
		width: 28px;
		height: 28px;
		border-radius: var(--r-sm);
		display: flex;
		align-items: center;
		justify-content: center;
		box-shadow: inset 0 0 0 2px var(--ink3);
		color: transparent;
		transition:
			background-color var(--dur-2) var(--ease-out),
			color var(--dur-2) var(--ease-out);
	}
	.chk:has(input:checked) {
		background: var(--accbg);
		box-shadow: inset 0 0 0 2px var(--acc);
	}
	.chk:has(input:checked) .box {
		background: var(--acc);
		color: var(--sf);
		box-shadow: none;
	}
	.chk:has(input:focus-visible) {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	@media (hover: hover) {
		.chk:hover {
			box-shadow: inset 0 0 0 2px var(--ink3);
		}
	}
	.chk-words {
		display: grid;
		gap: 2px;
		min-width: 0;
	}
	.chk-title {
		font-weight: 700;
	}
	.chk-hint {
		font-size: var(--t-sm);
		color: var(--ink2);
		line-height: 1.4;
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
		gap: var(--pub-grid-gap);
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
