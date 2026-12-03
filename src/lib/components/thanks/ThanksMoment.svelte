<script lang="ts">
	// The gentle moment for new thanks, once: a compact card in the moment dock (MomentDock: one
	// overlay at a time, a countdown line). It takes no focus and goes after a few seconds (held
	// while hovered or focused), on navigation or on close. Under reduced motion it just appears.
	import { afterNavigate, invalidate } from '$app/navigation';
	import Icon from '../Icon.svelte';
	import MomentDock from '../game/MomentDock.svelte';
	import { reasonInfo, type Thanks } from '#lib/thanks.js';
	import { overlays } from '#lib/overlays.svelte.js';
	import { playSound } from '#lib/sound.js';

	let { thanks }: { thanks: Thanks[] } = $props();

	const first = $derived(thanks[0]);
	let gone = $state(false);
	let booted = false;
	let played = false;

	async function finish() {
		if (gone) return;
		gone = true;
		try {
			await fetch('/my/thanks/seen', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: '{}'
			});
			await invalidate('rota:data');
		} catch {
			// Not saved: it shows once more next time, which is harmless.
		}
	}

	$effect(() => {
		if (overlays.visible !== 'moment' || played) return;
		played = true;
		playSound('ready');
	});
	afterNavigate(() => {
		if (!booted) booted = true;
		else if (overlays.visible === 'moment') void finish();
	});
</script>

<MomentDock wanted={!!first && !gone} ms={8000} ondone={() => void finish()}>
	{#snippet mark()}
		<span class="tile"><Icon name="heart" size={22} /></span>
	{/snippet}
	<p class="kick">Thank you from {first.from}</p>
	<p class="h">{reasonInfo(first.reason).label}</p>
	{#if first.note}<p class="line">{first.note}</p>{/if}
	<p class="line">
		{#if thanks.length > 1}<span>And {thanks.length - 1} more. </span>{/if}
		<a href="/my/learn/progress#thanks">See your thanks</a>
	</p>
</MomentDock>

<style>
	.tile {
		display: grid;
		place-items: center;
		width: 2.75rem;
		height: 2.75rem;
		border-radius: var(--r-sm);
		background: color-mix(in srgb, var(--game-orchid) 16%, var(--sf));
		color: var(--game-orchid);
	}
	.kick {
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	.h {
		font-size: var(--t-base);
		font-weight: var(--w-bold);
	}
	.line {
		font-size: var(--t-sm);
		color: var(--ink2);
		overflow-wrap: anywhere;
	}
	a {
		color: var(--acc);
		font-weight: var(--w-semi);
	}
</style>
