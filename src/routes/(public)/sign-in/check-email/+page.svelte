<script lang="ts">
	// Step two, by the link instead of the code: what to do with the email, on the same quiet
	// stage as the rest of sign in (round 2, SignInStage). It never says whether the address is
	// on the rota.
	import { page } from '$app/state';
	import Seo from '#lib/components/Seo.svelte';
	import { Button } from '#lib/components/ui/index.js';
	import { coordinatorList } from '#lib/content/involved.js';
	import SignInStage from '#lib/components/signin/SignInStage.svelte';

	const steps = [
		'Open your email on the device you want to use.',
		'Look for the sign-in email from Crestview Media & Worship.',
		'Tap the Sign in button inside. It works for 20 minutes, once.'
	];
</script>

<Seo title="Check your email" noindex />

<SignInStage
	step={2}
	title="Check your email"
	lede="If that email is on a Crestview team or church staff, a sign-in email is on its way. Use its link or its code."
>
	<div class="what">
		<ol class="steps">
			{#each steps as s, i (s)}
				<li><span class="n" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>{s}</li>
			{/each}
		</ol>
		<div class="si-actions">
			<Button href="/sign-in/code" size="lg">Type the code instead</Button>
			<Button href="/sign-in" variant="secondary" size="lg">Try a different email</Button>
		</div>
	</div>

	{#snippet after()}
		<p>
			<strong>Nothing after ten minutes?</strong> Check your junk or spam folder. If it is not
			there, ask a leader ({coordinatorList(page.data.coordinators)}). They can check which email
			your team has for you.
		</p>
	{/snippet}
</SignInStage>

<style>
	.what {
		display: grid;
		gap: var(--pub-stack-2);
	}
	.steps {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
		border-top: 1px solid color-mix(in srgb, var(--pub-on-stage) 18%, transparent);
	}
	.steps li {
		display: grid;
		grid-template-columns: 3rem minmax(0, 1fr);
		gap: var(--s-3);
		align-items: baseline;
		padding-block: var(--s-4);
		border-bottom: 1px solid color-mix(in srgb, var(--pub-on-stage) 18%, transparent);
		font-size: var(--t-lg);
		line-height: var(--lh-body);
	}
	.n {
		font-variant-numeric: tabular-nums;
		color: var(--pub-quiet-on-stage);
	}
	strong {
		color: var(--pub-on-stage);
	}
</style>
