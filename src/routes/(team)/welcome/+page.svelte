<script lang="ts">
	// First stop after the emailed link: offer a passkey (face, fingerprint or screen lock),
	// then carry on. Form template with a "good to know" side card.
	import { onMount } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { Button, Card, ListRow, PageHeader } from '#lib/components/ui/index.js';
	import { authClient, passkeysWork } from '#lib/auth-client.js';
	import { rise } from '#lib/motion.js';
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

<div class="page-wrap">
	<PageHeader
		title="You're signed in, {data.rota}"
		lede={data.shared
			? "You're on a shared computer. You'll be signed out when you close the browser, or after 12 hours."
			: 'You will stay signed in on this device.'}
	/>

	<div class="grid-main">
		<Card pad="lg" label="Sign in faster">
			{#if data.shared}
				<div class="body">
					<h2 class="h2">On a shared computer</h2>
					<p class="quiet">
						We won't remember you on this computer. When you're done, press Sign out, or close the
						browser. Next time, we'll email you a fresh code.
					</p>
					<Button size="lg" full href={data.next} iconEnd="arrow-right">Carry on</Button>
					<form method="POST" action="/sign-out">
						<Button type="submit" variant="quiet" full>Sign out now</Button>
					</form>
				</div>
			{:else if done}
				<div class="center" role="status" in:rise>
					<span class="tick" aria-hidden="true"><Icon name="check" size={40} stroke={2.6} /></span>
					<h2 class="h2">All set</h2>
					<p class="quiet">
						Next time, tap "Sign in with face or fingerprint" on the sign-in page.
					</p>
					<Button size="lg" full href={data.next} iconEnd="arrow-right">Carry on</Button>
				</div>
			{:else if canPasskey === false}
				<div class="body">
					<h2 class="h2">Welcome to the team area</h2>
					<p class="quiet">When you need to sign in again, we'll email you a fresh link.</p>
					<Button size="lg" full href={data.next} iconEnd="arrow-right">Carry on</Button>
				</div>
			{:else}
				<div class="body">
					<span class="key" aria-hidden="true"><Icon name="user" size={30} /></span>
					<h2 class="h2">Sign in faster next time?</h2>
					<p class="quiet">
						Your phone or computer can remember you, so next time you use your face, fingerprint or
						screen lock instead of waiting for an email. Nothing about your face or fingerprint is
						sent to us.
					</p>
					{#if problem}<p class="note-bad" role="alert" transition:rise>{problem}</p>{/if}
					<Button size="lg" full onclick={enrol} disabled={busy || !canPasskey}>
						{busy ? 'Waiting for your device...' : 'Use face or fingerprint next time'}
					</Button>
					<Button variant="quiet" full href={data.next}>Not now</Button>
				</div>
			{/if}
		</Card>

		<Card pad="flush" tone="tint" label="Good to know">
			<h2 class="side-h">Good to know</h2>
			<ul class="ui-list">
				<ListRow title="You can skip this" meta="The email link always works." />
				<ListRow
					title="Shared or church computer?"
					meta={'Choose "Not now", and sign out when you\'re done.'}
				/>
				<ListRow title="What's inside" meta="Your Sundays, your checklist, and swaps." />
			</ul>
		</Card>
	</div>
</div>

<style>
	.body,
	.center {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
	}
	.center {
		align-items: center;
		text-align: center;
	}
	.h2 {
		font-family: var(--serif);
		font-size: var(--t-xl);
		font-weight: 600;
		line-height: 1.2;
	}
	.quiet {
		color: var(--ink2);
	}
	.key,
	.tick {
		width: 64px;
		height: 64px;
		border-radius: var(--r-pill);
		display: flex;
		align-items: center;
		justify-content: center;
		background: var(--skybg);
		color: var(--sky);
	}
	.tick {
		width: 84px;
		height: 84px;
		background: var(--okbg);
		color: var(--ok);
		animation: pop var(--dur-3) var(--ease-spring) both;
	}
	.side-h {
		padding: var(--s-5) var(--s-5) var(--s-2);
		font-size: var(--t-md);
		font-weight: 700;
	}
	@keyframes pop {
		from {
			transform: scale(0.5);
			opacity: 0;
		}
		to {
			transform: scale(1);
			opacity: 1;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.tick {
			animation: none;
		}
	}
</style>
