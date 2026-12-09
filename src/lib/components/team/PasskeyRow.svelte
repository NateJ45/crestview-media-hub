<script lang="ts">
	// The passkey row in Settings (DESIGN.md "Personal settings"): where it stands in words, one
	// button to set one up on this device, and Remove behind a confirm. Never on a shared
	// computer. Nothing about a face or fingerprint is sent to the hub.
	import { onMount } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { Button, ConfirmSheet, SettingRow } from '../ui/index.js';
	import { authClient, passkeysWork } from '#lib/auth-client.js';
	import { toast } from '#lib/toast.svelte.js';

	let { ids, shared = false }: { ids: string[]; shared?: boolean } = $props();

	let can = $state<boolean | null>(null);
	let busy = $state(false);
	let asking = $state(false);
	onMount(async () => (can = await passkeysWork()));

	const count = $derived(ids.length);
	const hint = $derived(
		shared
			? 'This is a shared computer, so no passkey is kept here.'
			: count
				? 'Sign in with your face, fingerprint or screen lock instead of waiting for an email.'
				: can === false
					? 'This device cannot keep a passkey. The emailed link and code still work.'
					: 'Sign in with your face, fingerprint or screen lock instead of waiting for an email. The emailed link always still works.'
	);

	async function setUp() {
		busy = true;
		const res = await authClient.passkey.addPasskey({ name: 'Crestview Media & Worship' });
		busy = false;
		if (res?.error) {
			toast.show({
				message: 'That did not finish. Try again, or keep using the email link.',
				tone: 'error'
			});
			return;
		}
		await invalidateAll();
		toast.show({
			message: 'All set. Next time, use your face, fingerprint or screen lock.',
			tone: 'ok'
		});
	}

	async function remove() {
		busy = true;
		try {
			for (const id of ids) {
				const res = await authClient.passkey.deletePasskey({ id });
				if (res?.error) throw new Error('remove');
			}
			asking = false;
			await invalidateAll();
			toast.show({ message: 'Removed. Sign in with the emailed link from now on.', tone: 'ok' });
		} catch {
			toast.show({ message: 'That did not work. Try again.', tone: 'error' });
		} finally {
			busy = false;
		}
	}
</script>

<SettingRow
	label="Passkey"
	{hint}
	state={count ? (count === 1 ? 'Set up' : `${count} set up`) : 'Not set up'}
	stateTone={count ? 'on' : 'off'}
>
	{#if !shared && can}
		<Button size="sm" variant={count ? 'secondary' : 'primary'} {busy} onclick={setUp}>
			{count ? 'Add this device' : 'Set up'}
		</Button>
	{/if}
	{#if count}
		<Button size="sm" variant="quiet" disabled={busy} onclick={() => (asking = true)}>
			Remove
		</Button>
	{/if}
</SettingRow>

<ConfirmSheet
	bind:open={asking}
	title={count === 1 ? 'Remove your passkey?' : 'Remove your passkeys?'}
	body="You will sign in with the emailed link and code again. You can set a passkey up again any time."
	confirmLabel="Remove"
	cancelLabel="Keep"
	{busy}
	onconfirm={remove}
/>
