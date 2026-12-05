<script lang="ts" module>
	/** Switch another of your devices off (this one also unsubscribes in the browser). */
	async function remove(id: string): Promise<void> {
		const res = await fetch('/push/subscribe', {
			method: 'DELETE',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ id })
		});
		if (!res.ok) throw new Error('That did not save. Try again.');
	}
</script>

<script lang="ts">
	// Phone alerts in Settings, as rows of the Notifications group (DESIGN.md "Personal
	// settings"): this device first, then any other device of theirs with alerts on. The browser
	// is asked for permission only after the person presses a button that says what they will
	// get. Each row says its state in words beside a mark, never colour alone.
	import { onMount } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import Button from '../ui/Button.svelte';
	import SettingRow from '../ui/SettingRow.svelte';
	import { device, thisDeviceId, turnPushOff, turnPushOn } from '#lib/install.svelte.js';
	import { NOT_ON_WORDS } from '#lib/push-rules.js';
	import { toast } from '#lib/toast.svelte.js';
	import type { PushStatus, Device } from '#lib/server/push.js';

	let {
		push,
		devices,
		shared = false
	}: { push: PushStatus; devices: Device[]; shared?: boolean } = $props();

	let mine = $state('');
	let looked = $state(false);
	let busy = $state(false);
	const on = $derived(!!mine && devices.some((d) => d.id === mine));
	const others = $derived(devices.filter((d) => d.id !== mine));

	onMount(async () => {
		device.start();
		mine = await thisDeviceId().catch(() => '');
		looked = true;
	});

	async function run(f: () => Promise<void>) {
		busy = true;
		try {
			await f();
			await invalidateAll();
		} catch (e) {
			toast.show({ message: (e as Error).message, tone: 'error' });
		} finally {
			busy = false;
		}
	}
	// Scroll to a group on this page and put focus on its heading, so a keyboard or screen reader
	// lands there too. Reduced motion jumps instead of gliding.
	function goTo(id: string) {
		const h = document.getElementById(`${id}-h`);
		if (!h) return;
		const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
		h.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
		h.setAttribute('tabindex', '-1');
		h.focus({ preventScroll: true });
	}
	const turnOn = () =>
		run(async () => {
			mine = await turnPushOn(push.publicKey!);
			toast.show({
				message: 'Alerts are on for this device.',
				tone: 'ok',
				link: { label: 'Choose which', onclick: () => goTo('notifications') }
			});
		});
	const turnOff = (id: string) =>
		run(async () => {
			await turnPushOff(id);
			mine = '';
			toast.show({ message: 'Alerts are off on this device.', tone: 'ok' });
		});
	const view = $derived.by(() => {
		if (!push.on) return { state: 'Not switched on', hint: NOT_ON_WORDS };
		if (shared)
			return { state: 'Off', hint: 'This is a shared computer, so alerts stay off here.' };
		if (!device.ready || !looked) return { state: 'Checking', hint: 'Looking at this device.' };
		if (on)
			return {
				state: 'On',
				hint: 'Only things that need you. Quiet from 9pm to 8am, except Sunday morning.',
				act: 'off' as const
			};
		if (device.support === 'needs-install')
			return {
				state: 'Off',
				hint: 'Put the hub on your home screen first, then open it from the icon. iOS 16.4 or later.',
				act: 'install' as const
			};
		if (device.support === 'unsupported')
			return { state: 'Off', hint: 'This browser cannot receive alerts.' };
		if (device.support === 'blocked')
			return {
				state: 'Blocked',
				hint: "Alerts are blocked for the hub on this device. Allow them in the browser's settings, then come back."
			};
		return {
			state: 'Off',
			hint: 'A buzz only when something needs you: a cover ask, your Sunday changing, a meeting wanting an answer. Quiet from 9pm to 8am.',
			act: 'on' as const
		};
	});
</script>

<SettingRow
	label="Alerts on this device"
	tag={push.on ? 'Sends to this device' : undefined}
	reach
	hint={view.hint}
	state={view.state}
	stateTone={view.state === 'On' ? 'on' : view.state === 'Blocked' ? 'wait' : 'off'}
>
	{#if view.act === 'off'}
		<Button size="sm" variant="secondary" {busy} onclick={() => turnOff(mine)}>Turn off</Button>
	{:else if view.act === 'on'}
		<Button size="sm" icon="bell" {busy} onclick={turnOn}>Turn on</Button>
	{:else if view.act === 'install'}
		<Button size="sm" variant="secondary" onclick={() => goTo('phone')}>Show me how</Button>
	{/if}
</SettingRow>
{#if push.on}
	{#each others as d (d.id)}
		<SettingRow label={d.label} hint="Another of your devices." state="On" stateTone="on">
			<Button size="sm" variant="secondary" {busy} onclick={() => run(() => remove(d.id))}>
				Turn off
			</Button>
		</SettingRow>
	{/each}
{/if}
