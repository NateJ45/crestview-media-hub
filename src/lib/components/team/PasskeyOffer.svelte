<script lang="ts">
	// "Sign in faster on this device": the calm passkey offer on My Sundays, for someone who has
	// no passkey yet. The server decides whether to offer at all (never on a shared session, not
	// within 30 days of "Not now": src/lib/passkey-offer.ts); the card then draws only once this
	// browser says it can do it. Two equal choices, so "Not now" is as easy as "Set up". Nothing
	// about a face or fingerprint is sent to the hub.
	import { onMount } from 'svelte';
	import { Button, Card } from '../ui/index.js';
	import { authClient, passkeysWork } from '#lib/auth-client.js';
	import { postAction } from '#lib/forms/enhance.js';
	import { expand, rise } from '#lib/motion.js';
	import { toast } from '#lib/toast.svelte.js';

	let can = $state(false);
	let away = $state(false);
	let busy = $state(false);
	let problem = $state('');
	onMount(async () => (can = await passkeysWork()));

	async function setUp() {
		busy = true;
		problem = '';
		const res = await authClient.passkey.addPasskey({ name: 'Media hub' });
		busy = false;
		if (res?.error) {
			problem = 'That did not finish. You can try again, or keep using the email link.';
			return;
		}
		away = true;
		toast.show({
			message: 'All set. Next time, use your face, fingerprint or screen lock.',
			tone: 'ok'
		});
	}

	async function notNow() {
		away = true;
		try {
			await postAction('/my?/passkeyLater', {});
		} catch (e) {
			away = false;
			toast.show({ message: (e as Error).message, tone: 'error' });
		}
	}
</script>

{#if can && !away}
	<div transition:expand>
		<Card title="Sign in faster on this device">
			<div class="body">
				<p>
					Use your face, fingerprint or screen lock next time, instead of waiting for an email.
					Nothing about your face or fingerprint is sent to us.
				</p>
				{#if problem}<p class="note-bad" role="alert" in:rise>{problem}</p>{/if}
				<div class="pair">
					<Button onclick={setUp} {busy} busyLabel="Waiting for your device">Set up</Button>
					<Button variant="secondary" onclick={notNow} disabled={busy}>Not now</Button>
				</div>
			</div>
		</Card>
	</div>
{/if}

<style>
	.body {
		display: grid;
		gap: var(--s-3);
	}
	p {
		margin: 0;
		color: var(--ink2);
	}
	/* Two equal buttons side by side. */
	.pair {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--s-3);
	}
</style>
