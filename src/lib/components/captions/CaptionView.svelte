<script lang="ts">
	// The two caption views (docs/CAPTIONS-PLAN.md): `watch` is a full screen for a room screen or a
	// phone, `obs` is a transparent bottom strip for the stream's browser source. Both poll the
	// signed feed every couple of seconds. Large text follows the text-size setting through the
	// type tokens, nothing animates (so reduced motion needs nothing), and the honest line is
	// always there. Only words are drawn, never {@html}.
	import { onMount } from 'svelte';
	import { CAPTION_STATUS_LINE, type CaptionFeed } from '#lib/captions.js';

	let { mode, token }: { mode: 'watch' | 'obs'; token: string | null } = $props();

	const SHOWN = $derived(mode === 'obs' ? 2 : 6);
	let lines = $state<{ n: number; text: string }[]>([]);
	let live = $state(false);
	let paused = $state<string | null>(null);
	let reached = $state(true);
	let run = '';
	let last = 0;

	async function poll() {
		try {
			const q = new URLSearchParams({ after: String(last) });
			if (token) q.set('t', token);
			const res = await fetch(`/captions/feed?${q}`, { cache: 'no-store' });
			if (!res.ok) throw new Error('feed');
			const feed = (await res.json()) as CaptionFeed;
			reached = true;
			live = feed.live;
			paused = feed.paused;
			if (feed.run !== run) {
				// A new run (or none): start clean.
				run = feed.run ?? '';
				lines = [];
				last = 0;
				if (feed.lines.length) {
					lines = feed.lines.slice(-12);
					last = feed.last;
				}
				return;
			}
			if (feed.lines.length) {
				lines = [...lines, ...feed.lines].slice(-12);
				last = feed.last;
			}
		} catch {
			reached = false;
		}
	}

	onMount(() => {
		void poll();
		const t = setInterval(poll, 2000);
		return () => clearInterval(t);
	});

	const visible = $derived(lines.slice(-SHOWN));
</script>

<svelte:head>
	<title>Captions · Crestview Media &amp; Worship</title>
	<meta name="robots" content="noindex" />
	<meta name="referrer" content="no-referrer" />
</svelte:head>

<main class="cap {mode}" aria-label="Live captions">
	<div class="words" aria-live="polite" aria-atomic="false">
		{#if live && visible.length}
			{#each visible as line, i (line.n)}
				<p class:now={i === visible.length - 1}>{line.text}</p>
			{/each}
		{:else if mode === 'watch'}
			<p class="idle">
				{#if !reached}
					Looking for the captions…
				{:else if live}
					Waiting for someone to speak.
				{:else}
					Captions are not running right now.
				{/if}
			</p>
		{/if}
	</div>
	<footer>
		{#if paused}<span class="pause">{paused}</span>{/if}
		<span>{CAPTION_STATUS_LINE}</span>
	</footer>
</main>

<style>
	.cap {
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		justify-content: flex-end;
		min-height: 100dvh;
		padding: var(--s-6);
		color-scheme: dark;
		font-family: var(--sans);
	}
	/* An OBS browser source is only see-through when the page itself is: the page background is
	   the hub's own colour otherwise. */
	:global(html:has(.cap.obs)),
	:global(body:has(.cap.obs)) {
		background: transparent !important;
	}
	.watch {
		background: #000; /* raw-ok: a room screen is always black with white text */
		color: #fff; /* raw-ok: always white on the black room screen */
	}
	.obs {
		background: transparent;
		color: #fff; /* raw-ok: the stream overlay is white text with a dark outline */
		padding-block: var(--s-4);
	}
	.words {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	p {
		margin: 0;
		font-size: calc(var(--t-display) * 0.9);
		line-height: var(--lh-snug);
		font-weight: var(--w-semi);
		opacity: 0.6;
		overflow-wrap: anywhere;
	}
	p.now {
		opacity: 1;
		font-size: calc(var(--t-display) * 1.15);
	}
	.obs p {
		opacity: 1;
		font-size: calc(var(--t-display) * 1);
		text-align: center;
		text-shadow:
			0 0 var(--s-1) #000,
			/* raw-ok: dark outline keeps white text legible on any video */ 0 0 var(--s-2) #000; /* raw-ok: dark outline */
	}
	.idle {
		opacity: 0.8;
		font-size: var(--t-xl);
		font-weight: var(--w-medium);
	}
	footer {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2) var(--s-4);
		margin-top: var(--s-6);
		font-size: var(--t-sm);
		opacity: 0.85;
	}
	.obs footer {
		justify-content: center;
		margin-top: var(--s-2);
		font-size: var(--t-xs);
		text-shadow: 0 0 var(--s-1) #000; /* raw-ok: dark outline */
	}
	.pause {
		font-weight: var(--w-semi);
	}
</style>
