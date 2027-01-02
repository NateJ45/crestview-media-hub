<script lang="ts">
	// How to open the hub like an app on the device in the hand: the browser's own dialog behind a
	// button (Android and desktop Chrome and Edge), drawn steps on an iPhone or iPad (there is no
	// dialog there), or that browser's own menu in words. A phone is never told about a computer.
	// Used by Settings, Get set up and the one hint.
	import Icon from '../Icon.svelte';
	import Button from '../ui/Button.svelte';
	import { device } from '#lib/install.svelte.js';
	import { rise } from '#lib/motion.js';
	import { toast } from '#lib/toast.svelte.js';
	import { onMount } from 'svelte';

	let {
		oninstalled,
		compact = false
	}: {
		oninstalled?: () => void;
		/** One line and a link to the drawn steps, for Get set up. */
		compact?: boolean;
	} = $props();
	let asking = $state(false);

	onMount(() => device.start());

	async function install() {
		asking = true;
		try {
			if (await device.promptInstall()) {
				toast.show({
					message:
						device.by === 'phone'
							? 'Added. Open it from your home screen.'
							: 'Installed. Open it like any other app.',
					tone: 'ok'
				});
				oninstalled?.();
			}
		} finally {
			asking = false;
		}
	}

	const IOS = [
		{ icon: 'share-up', title: 'Tap Share', how: 'At the bottom of Safari, or by the address.' },
		{ icon: 'add-square', title: 'Add to Home Screen', how: 'Scroll down the list to find it.' },
		{ icon: 'check', title: 'Tap Add', how: 'Then open the hub from its new icon.' }
	] as const;
</script>

{#if !device.ready}
	<p class="quiet">Checking this device…</p>
{:else}
	<div class="wrap" in:rise>
		{#if device.install === 'installed'}
			<p class="state">
				<span class="ok"><Icon name="check" size={18} stroke={3} /></span> The hub is on this device.
			</p>
		{:else if device.install === 'prompt'}
			{#if device.by === 'phone'}
				<p>Open it like any other app, full screen, straight to your Sundays.</p>
				<Button icon="smartphone" busy={asking} onclick={install}>Add to home screen</Button>
			{:else}
				<p>It gets its own window and icon, and opens straight to your Sundays.</p>
				<Button busy={asking} onclick={install}>Install on this computer</Button>
			{/if}
		{:else if device.install === 'ios' && compact}
			<p class="quiet">
				Tap Share, then Add to Home Screen.
				<a href="/my/settings#phone">Show me the steps</a>
			</p>
		{:else if device.install === 'ios'}
			<ol class="steps">
				{#each IOS as s, i (s.title)}
					<li>
						<span class="art" aria-hidden="true">
							<Icon name={s.icon} size={26} />
							<span class="n">{i + 1}</span>
						</span>
						<span class="words">
							<strong>{s.title}</strong>
							<span>{s.how}</span>
						</span>
					</li>
				{/each}
			</ol>
			<p class="quiet">
				Notifications on iPhone and iPad work only from the home screen icon (iOS 16.4 or later). No
				"Add to Home Screen" in the list? Open the hub in Safari.
			</p>
		{:else if device.by === 'phone'}
			<p>
				In the browser's menu, choose <strong>Install app</strong> or
				<strong>Add to Home screen</strong>.
			</p>
		{:else if device.by === 'mac-safari'}
			<p>
				In Safari's <strong>File</strong> menu, choose <strong>Add to Dock</strong>.
			</p>
		{:else}
			<p>
				Look for <strong>Install</strong> in the address bar or the browser's menu. Not every browser
				has it. To have the hub on your phone, open it there.
			</p>
		{/if}
	</div>
{/if}

<style>
	.wrap {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-3);
		width: 100%;
	}
	/* Instructions read as the row's description, the same size as the drawn steps below. */
	p {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	p :global(strong) {
		color: var(--ink);
	}
	.quiet {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.state {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		font-weight: var(--w-semi);
	}
	.ok {
		display: grid;
		place-items: center;
		width: 28px;
		height: 28px;
		border-radius: 50%;
		background: var(--okbg);
		color: var(--ok);
	}
	.steps {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		width: 100%;
	}
	li {
		display: flex;
		gap: var(--s-3);
		align-items: center;
		padding: var(--s-3);
		border-radius: var(--r-sm);
		background: var(--sf2);
		box-shadow: var(--ring);
		min-width: 0;
	}
	.art {
		position: relative;
		flex: none;
		display: grid;
		place-items: center;
		width: 48px;
		height: 48px;
		border-radius: var(--r-sm);
		background: var(--accbg);
		color: var(--acc);
	}
	.n {
		position: absolute;
		top: calc(var(--s-1h) * -1);
		left: calc(var(--s-1h) * -1);
		display: grid;
		place-items: center;
		width: 20px;
		height: 20px;
		border-radius: 50%;
		background: var(--acc);
		color: var(--sf);
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
	}
	.words {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.words span {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
