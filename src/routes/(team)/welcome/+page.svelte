<script lang="ts">
	// First stop after the emailed link: offer a passkey (face, fingerprint or screen lock),
	// then carry on. One card, the offer and "Not now" at equal weight (side by side when there
	// is room, stacked on a phone), and "Good to know" beside it from 52rem, under it below. A device that cannot do a passkey has nothing to be offered, so it goes straight on to
	// the page the person wanted (wave 2.7); the "Carry on" card is only the fallback if that
	// navigation does not happen. A shared computer keeps its own card: it says how the session ends.
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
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
	// Sign out is a plain post (a full reload); the button still shows busy.
	let leaving = $state(false);
	onMount(async () => {
		canPasskey = await passkeysWork();
		if (!canPasskey && !data.shared) void goto(data.next, { replaceState: true });
	});

	async function enrol() {
		busy = true;
		problem = '';
		const res = await authClient.passkey.addPasskey({ name: 'Crestview Media & Worship' });
		busy = false;
		if (res?.error) {
			problem = 'That did not finish. You can try again, or carry on and use the email link.';
			return;
		}
		done = true;
	}
</script>

<svelte:head><title>Welcome · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap page-col">
	<div class="head-col by-form-aside" style:--head-m="40rem">
		<PageHeader
			title="You're signed in, {data.rota}"
			lede={data.shared
				? "You're on a shared computer. You'll be signed out when you close the browser, or after 12 hours."
				: 'You will stay signed in on this device.'}
		/>
	</div>

	<div class="split-wrap">
		<div class="split form-aside">
			<div>
				<Card pad="lg" label="Sign in faster">
					<div class="body">
						{#if data.shared}
							<h2>On a shared computer</h2>
							<p>
								We won't remember you on this computer. When you're done, press Sign out, or close
								the browser. Next time, we'll email you a fresh code.
							</p>
							<div class="acts">
								<Button size="lg" href={data.next} iconEnd="arrow-right">Carry on</Button>
								<form method="POST" action="/sign-out" onsubmit={() => (leaving = true)}>
									<Button type="submit" variant="quiet" busy={leaving}>Sign out now</Button>
								</form>
							</div>
						{:else if done}
							<div class="body" role="status" in:rise={{ duration: 140 }}>
								<h2><Icon name="check" size={28} stroke={2.6} /> All set</h2>
								<p>Next time, tap "Sign in with face or fingerprint" on the sign-in page.</p>
								<div class="acts">
									<Button size="lg" href={data.next} iconEnd="arrow-right">Carry on</Button>
								</div>
							</div>
						{:else if canPasskey === false}
							<h2>Welcome to the team area</h2>
							<p>When you need to sign in again, we'll email you a fresh link.</p>
							<div class="acts">
								<Button size="lg" href={data.next} iconEnd="arrow-right">Carry on</Button>
							</div>
						{:else}
							<h2>Sign in faster next time?</h2>
							<p>
								Your phone or computer can remember you, so next time you use your face, fingerprint
								or screen lock instead of waiting for an email. Nothing about your face or
								fingerprint is sent to us.
							</p>
							{#if problem}<p class="note-bad" role="alert" transition:rise={{ duration: 140 }}>
									{problem}
								</p>{/if}
							<!-- Two equal choices, the same width: saying no is as easy as saying yes. -->
							<div class="acts pair">
								<Button size="lg" onclick={enrol} {busy} disabled={!canPasskey}>
									{busy ? 'Waiting for your device...' : 'Use face or fingerprint'}
								</Button>
								<Button size="lg" variant="secondary" href={data.next}>Not now</Button>
							</div>
						{/if}
					</div>
				</Card>
			</div>

			<aside class="split-sticky" aria-label="Good to know">
				<Card title="Good to know" pad="flush">
					<ul class="ui-list">
						<ListRow
							title="You can skip this"
							meta="The email link always works."
							metaLines="all"
						/>
						<ListRow
							title="Shared or church computer?"
							meta={'Choose "Not now", and sign out when you\'re done.'}
							metaLines="all"
						/>
						<ListRow
							title="What's inside"
							meta="Your Sundays, your checklist, and swaps."
							metaLines="all"
						/>
					</ul>
				</Card>
			</aside>
		</div>
	</div>
</div>

<style>
	.body {
		display: grid;
		gap: var(--s-4);
	}
	h2 {
		margin: 0;
		display: flex;
		align-items: center;
		gap: var(--s-2);
		font-size: var(--t-lg);
		font-weight: var(--w-bold);
	}
	p {
		margin: 0;
		color: var(--ink2);
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
	}
	.pair {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(15rem, 100%), 1fr));
	}
</style>
