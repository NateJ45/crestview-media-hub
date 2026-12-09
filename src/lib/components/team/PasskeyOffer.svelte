<script lang="ts">
	// "Sign in faster on this device": the calm passkey offer on My Sundays, for someone who has
	// no passkey yet. The server decides whether to offer at all (never on a shared session, not
	// within 30 days of "Not now": src/lib/passkey-offer.ts); the card then draws only once this
	// browser says it can do it. Two equal choices, so "Not now" is as easy as "Set up". Nothing
	// about a face or fingerprint is sent to the hub.
	import { onMount } from 'svelte';
	import { Button, Card, IconTile } from '../ui/index.js';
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
		const res = await authClient.passkey.addPasskey({ name: 'Crestview Media & Worship' });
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
	<!-- A compact offer row (polish 2026-12-05): icon, a bold line and one sentence, then the two
	     choices at their own width on the right. Narrow, the buttons wrap under the words. -->
	<div transition:expand>
		<Card pad="md" label="Sign in faster on this device">
			<div class="offer">
				<IconTile sem="sign-ins" size="sm" />
				<div class="words">
					<h2 class="title">Sign in faster on this device</h2>
					<p>
						Use your face, fingerprint or screen lock instead of waiting for an email. Nothing about
						your face or fingerprint is sent to us.
					</p>
					{#if problem}<p class="note-bad" role="alert" in:rise>{problem}</p>{/if}
				</div>
				<div class="pair">
					<Button onclick={setUp} {busy} busyLabel="Waiting for your device">Set up</Button>
					<Button variant="secondary" onclick={notNow} disabled={busy}>Not now</Button>
				</div>
			</div>
		</Card>
	</div>
{/if}

<style>
	.offer {
		container: offer / inline-size;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: var(--s-2) var(--s-3);
		align-items: start;
	}
	.words {
		display: grid;
		gap: var(--s-1);
		min-width: 0;
	}
	.title {
		margin: 0;
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
	}
	p {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	/* Under the words on a narrow card, lined up with them; beside them from 40rem. */
	.pair {
		grid-column: 2;
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	@container offer (min-width: 40rem) {
		.offer {
			grid-template-columns: auto minmax(0, 1fr) auto;
			align-items: center;
		}
		.pair {
			grid-column: 3;
			flex-wrap: nowrap;
		}
	}
</style>
