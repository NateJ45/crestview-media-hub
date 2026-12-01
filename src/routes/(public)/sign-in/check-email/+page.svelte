<script lang="ts">
	import { page } from '$app/state';
	import Seo from '#lib/components/Seo.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { Button, Card, PageHeader } from '#lib/components/ui/index.js';
	import { coordinatorList } from '#lib/content/involved.js';

	const steps = [
		'Open your email on the device you want to use.',
		'Look for the sign-in email from the Crestview Media Team.',
		'Tap the Sign in button inside. It works for 20 minutes, once.'
	];
</script>

<Seo title="Check your email" noindex />

<div class="page-wrap">
	<PageHeader
		title="Check your email"
		lede="If that email is on the Media Team rota, a sign-in email is on its way. Use its link or its code."
	/>

	<div class="grid-main">
		<Card pad="lg" label="What to do now">
			<div class="sent">
				<span class="sent-ic" aria-hidden="true"><Icon name="mail" size={30} /></span>
				<h2 class="card-h">What to do now</h2>
			</div>
			<ol class="steps">
				{#each steps as s, i (s)}
					<li><span class="n" aria-hidden="true">{i + 1}</span><span>{s}</span></li>
				{/each}
			</ol>
			<div class="acts">
				<Button href="/sign-in/code" variant="secondary">Type the code instead</Button>
				<Button href="/sign-in" variant="quiet">Try a different email</Button>
			</div>
		</Card>
		<Card tone="tint" label="Nothing after ten minutes?">
			<h2 class="card-h small">Nothing after ten minutes?</h2>
			<p class="help">
				Check your junk or spam folder. If it is not there, ask a coordinator ({coordinatorList(
					page.data.coordinators
				)}). They can check which email the rota has for you.
			</p>
		</Card>
	</div>
</div>

<style>
	.sent {
		display: flex;
		align-items: center;
		gap: var(--s-4);
	}
	.sent-ic {
		display: grid;
		place-items: center;
		width: 60px;
		height: 60px;
		border-radius: var(--r-lg);
		background: var(--skybg);
		color: var(--sky);
		animation: arrive var(--dur-3) var(--ease-spring) 120ms both;
	}
	@keyframes arrive {
		from {
			opacity: 0;
			transform: translateY(8px) scale(0.9);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.sent-ic {
			animation: none;
		}
	}
	.card-h {
		font-family: var(--sans);
		font-weight: 700;
		font-size: var(--t-lg);
	}
	.card-h.small {
		font-family: var(--sans);
		font-weight: 700;
		font-size: var(--t-md);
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
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
	}
	.help {
		line-height: 1.5;
		color: var(--ink2);
	}
</style>
