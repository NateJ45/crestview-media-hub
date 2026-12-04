<script lang="ts">
	// Share a link: the address in words, "Copy link", and a QR code a phone can scan. The
	// code is drawn here from the address by the small encoder the gear stickers use (#lib/qr):
	// no service is asked, nothing is sent anywhere. With `secret` the address is private to
	// one person (a calendar link): the panel says so and shows nothing a screenshot would leak
	// until the person asks for the code. DESIGN.md "Share panel".
	import type { Snippet } from 'svelte';
	import { Button } from '#lib/components/ui/index.js';
	import { qrSvg, type QrSvg } from '#lib/qr.js';
	import { toast } from '#lib/toast.svelte.js';

	let {
		url,
		name,
		qrUrl,
		secret = false,
		onused,
		copyDocked = false,
		children
	}: {
		/** The full address to share. */
		url: string;
		/** What it is, for the code's label: "Opening a Sunday", "Your calendar". */
		name: string;
		/** What the QR code holds, when it is not the copied address (a webcal link opens the calendar app). */
		qrUrl?: string;
		/** A private link: the address stays hidden until the person shows it. */
		secret?: boolean;
		/** Called after the link is copied. */
		onused?: () => void;
		/** The page's docked ActionBar already holds Copy link below 1024px: hide this one there. */
		copyDocked?: boolean;
		/** Extra actions beside the buttons (Reset the link). */
		children?: Snippet;
	} = $props();

	let showCode = $state(false);
	let showUrl = $state(false);

	// An address too long for the encoder simply has no code; the copy button still works.
	const code = $derived.by<QrSvg | null>(() => {
		try {
			return qrSvg(qrUrl ?? url);
		} catch {
			return null;
		}
	});

	async function copy() {
		try {
			await navigator.clipboard.writeText(url);
			toast.show({ message: 'Link copied.', tone: 'ok' });
			onused?.();
		} catch {
			showUrl = true;
			toast.show({ message: 'Could not copy. Press and hold the link to copy it.', tone: 'error' });
		}
	}
</script>

<div class="share">
	{#if secret}
		<p class="note">This link is yours alone. Anyone who has it can read your Sundays.</p>
	{/if}
	{#if !secret || showUrl}
		<p class="addr" data-share-url>{url}</p>
	{/if}
	<div class="btns">
		<span class="cp" class:docked={copyDocked}>
			<Button variant="secondary" icon="link" onclick={copy}>Copy link</Button>
		</span>
		{#if code}
			<Button
				variant="secondary"
				icon="camera"
				aria-expanded={showCode}
				onclick={() => (showCode = !showCode)}
			>
				{showCode ? 'Hide the QR code' : 'Show a QR code'}
			</Button>
		{/if}
		{#if secret}
			<Button variant="quiet" aria-expanded={showUrl} onclick={() => (showUrl = !showUrl)}>
				{showUrl ? 'Hide the address' : 'Show the address'}
			</Button>
		{/if}
		{@render children?.()}
	</div>
	{#if showCode && code}
		<figure>
			<svg
				viewBox="0 0 {code.size} {code.size}"
				shape-rendering="crispEdges"
				role="img"
				aria-label="QR code for {name}. Scan it with a phone camera."
			>
				<rect width={code.size} height={code.size} fill="#ffffff" />
				<path d={code.path} fill="#000000" />
			</svg>
			<figcaption>Point a phone camera at it.</figcaption>
		</figure>
	{/if}
</div>

<style>
	.share {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		min-width: 0;
	}
	.note,
	.addr {
		margin: 0;
	}
	.addr {
		font-size: var(--t-sm);
		color: var(--ink2);
		overflow-wrap: anywhere;
	}
	.btns {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.cp {
		display: contents;
	}
	@media (max-width: 1023.98px) {
		.cp.docked {
			display: none;
		}
	}
	figure {
		margin: 0;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--s-2);
	}
	svg {
		width: min(100%, 14rem);
		height: auto;
		border-radius: var(--r-sm);
		border: 1px solid var(--ln);
	}
	figcaption {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
</style>
