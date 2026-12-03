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
	// "This phone" in Settings: the home screen, and notifications for this one device. The
	// browser is asked for permission only after the person taps a button that says what they
	// will get. Everything says its state in words beside a mark, never colour alone.
	import { onMount } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import Icon from '../Icon.svelte';
	import Badge from '../ui/Badge.svelte';
	import Button from '../ui/Button.svelte';
	import InstallSteps from './InstallSteps.svelte';
	import { device, thisDeviceId, turnPushOff, turnPushOn } from '#lib/install.svelte.js';
	import { NOT_ON_WORDS } from '#lib/push-rules.js';
	import { rise } from '#lib/motion.js';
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
				message: 'This phone: notifications on.',
				tone: 'ok',
				link: { label: 'Choose which', onclick: () => goTo('notifications') }
			});
		});
	const turnOff = (id: string) =>
		run(async () => {
			await turnPushOff(id);
			mine = '';
			toast.show({ message: 'Notifications are off on this phone.', tone: 'ok' });
		});
</script>

<div class="parts">
	<section aria-labelledby="home-screen-h">
		<h3 id="home-screen-h">Home screen</h3>
		<InstallSteps />
	</section>

	<section aria-labelledby="push-h">
		<div class="line">
			<h3 id="push-h">Alerts on this phone</h3>
			{#if push.on && looked}
				<Badge tone={on ? 'ok' : 'neutral'}>
					<Icon name={on ? 'check' : 'bell'} size={14} stroke={2.6} />
					{on ? 'This phone: on' : 'This phone: off'}
				</Badge>
			{:else if !push.on}
				<Badge><Icon name="info" size={14} stroke={2.6} /> Not switched on</Badge>
			{/if}
		</div>

		{#if !push.on}
			<p>{NOT_ON_WORDS}</p>
		{:else if shared}
			<p>This is a shared computer, so notifications stay off here.</p>
		{:else if !device.ready || !looked}
			<p class="quiet">Checking this device…</p>
		{:else}
			<div class="act" in:rise>
				{#if on}
					<p>Only things that need you, never between 9pm and 8am except Sunday morning.</p>
					<Button variant="secondary" {busy} onclick={() => turnOff(mine)}>Turn off here</Button>
				{:else if device.support === 'needs-install'}
					<p>
						<a
							href="#home-screen-h"
							onclick={(e) => {
								e.preventDefault();
								goTo('home-screen');
							}}
						>
							Put it on your home screen
						</a>
						first, then open the hub from the icon. iOS 16.4 or later.
					</p>
				{:else if device.support === 'unsupported'}
					<p>This browser cannot receive notifications.</p>
				{:else if device.support === 'blocked'}
					<p>
						Notifications are blocked for the hub on this device. Allow them in the browser's
						settings, then come back.
					</p>
				{:else}
					<p>
						You get a buzz only when something needs you: someone asks you to cover, your Sunday
						changes, or a meeting wants an answer. Quiet from 9pm to 8am.
					</p>
					<Button icon="bell" {busy} onclick={turnOn}>Turn on notifications</Button>
				{/if}
			</div>
		{/if}

		{#if push.on && others.length}
			<ul class="others" aria-label="Your other devices with notifications">
				{#each others as d (d.id)}
					<li>
						<span><Icon name="smartphone" size={18} /> {d.label}</span>
						<Button size="sm" variant="quiet" {busy} onclick={() => run(() => remove(d.id))}>
							Turn off
						</Button>
					</li>
				{/each}
			</ul>
		{/if}
	</section>
</div>

<style>
	.parts {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
	}
	section {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-3);
		min-width: 0;
	}
	section + section {
		border-top: 1px solid var(--ln);
		padding-top: var(--s-4);
	}
	h3 {
		margin: 0;
		font-size: var(--t-base);
		font-weight: var(--w-semi);
	}
	p {
		margin: 0;
	}
	h3:focus {
		outline: none;
	}
	p a {
		color: var(--acc);
		font-weight: var(--w-semi);
		text-decoration: underline;
	}
	.line {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		width: 100%;
	}
	.act {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-3);
	}
	.quiet {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.others {
		list-style: none;
		margin: 0;
		padding: 0;
		width: 100%;
	}
	.others li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-2);
		min-height: var(--btn-h);
		border-top: 1px solid var(--ln);
	}
	.others span {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-width: 0;
	}
</style>
