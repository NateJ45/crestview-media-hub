<script lang="ts">
	// The gentle moment for new thanks, once: a non-blocking corner card like the level one. It
	// takes no focus, goes after a few seconds (paused on hover or focus), on navigation or on
	// close. Under reduced motion it just appears.
	import { onMount } from 'svelte';
	import { afterNavigate, invalidate } from '$app/navigation';
	import Icon from '../Icon.svelte';
	import { reasonInfo, type Thanks } from '#lib/thanks.js';
	import { appear, leave } from '#lib/motion.js';
	import { playSound } from '#lib/sound.js';

	let { thanks }: { thanks: Thanks[] } = $props();

	const first = $derived(thanks[0]);
	let gone = $state(false);
	let paused = $state(false);
	let booted = false;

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

	onMount(() => {
		playSound('ready');
		let left = 8;
		const t = setInterval(() => {
			if (!paused && --left <= 0) {
				clearInterval(t);
				void finish();
			}
		}, 1000);
		return () => clearInterval(t);
	});
	afterNavigate(() => {
		if (!booted) booted = true;
		else void finish();
	});
</script>

{#if first && !gone}
	<aside
		class="moment"
		data-tour-blocker
		role="status"
		in:appear
		out:leave
		onmouseenter={() => (paused = true)}
		onmouseleave={() => (paused = false)}
		onfocusin={() => (paused = true)}
		onfocusout={() => (paused = false)}
	>
		<span class="tile"><Icon name="heart" size={26} /></span>
		<div>
			<p class="kick">Thank you from {first.from}</p>
			<p class="h">{reasonInfo(first.reason).label}</p>
			{#if first.note}<p class="line">{first.note}</p>{/if}
			<p class="line">
				{#if thanks.length > 1}<span>And {thanks.length - 1} more. </span>{/if}
				<a href="/my/learn/progress#thanks">See your thanks</a>
			</p>
		</div>
		<button type="button" aria-label="Dismiss" onclick={() => void finish()}>
			<Icon name="close" size={18} />
		</button>
	</aside>
{/if}

<style>
	.moment {
		position: fixed;
		z-index: 40;
		bottom: var(--moment-bottom);
		right: var(--s-3);
		left: var(--s-3);
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: start;
		gap: var(--s-4);
		max-width: 26rem;
		margin-left: auto;
		padding: var(--s-4) var(--s-3) var(--s-4) var(--s-4);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--e-3);
		color: var(--ink);
	}
	@media (min-width: 1024px) {
		.moment {
			right: calc(var(--frame) + var(--gutter));
			left: auto;
			width: 26rem;
		}
	}
	.tile {
		display: grid;
		place-items: center;
		width: 3rem;
		height: 3rem;
		border-radius: var(--r-sm);
		background: color-mix(in srgb, var(--game-orchid) 16%, var(--sf));
		color: var(--game-orchid);
	}
	p {
		margin: 0;
	}
	.kick {
		font-size: var(--t-xs);
		font-weight: 700;
		color: var(--ink2);
	}
	.h {
		font-size: var(--t-md);
		font-weight: 700;
	}
	.line {
		font-size: var(--t-sm);
		color: var(--ink2);
		overflow-wrap: anywhere;
	}
	a {
		color: var(--acc);
		font-weight: 600;
	}
	button {
		display: grid;
		place-items: center;
		width: var(--tap);
		height: var(--tap);
		margin-top: calc(-1 * var(--s-2));
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink2);
		cursor: pointer;
	}
	button:focus-visible {
		outline: 3px solid var(--acc);
	}
</style>
