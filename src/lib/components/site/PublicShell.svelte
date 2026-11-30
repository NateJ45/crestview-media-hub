<script lang="ts">
	// The frame of every public page (docs/DESIGN.md "Public shell"): the page full bleed, two
	// corners laid over its top (TopLine), the Dock floating at the bottom, the Menu it opens,
	// the "Try a Sunday" dialog any /try link opens, and the closing footer. No sidebar, no bar,
	// no rounded panel. The signed-in areas use AppShell instead.
	import { page } from '$app/state';
	import { afterNavigate } from '$app/navigation';
	import ShortcutHelp from '#lib/components/ShortcutHelp.svelte';
	import type { Snippet } from 'svelte';
	import Closing from './Closing.svelte';
	import Dock from './Dock.svelte';
	import TopLine from './TopLine.svelte';
	import TryDialog from './TryDialog.svelte';
	import { backHref, rememberHub } from './hub-return.js';
	import { jobFromHref, shouldOpenTry, type TryJob } from './helpers.js';

	let { children }: { children: Snippet } = $props();

	// "Back to the hub" for anyone signed in: the hub page they came from, else their home.
	let from = $state<string | null>(null);
	afterNavigate((nav) => {
		const url = nav.from?.url;
		from = rememberHub(url ? url.pathname + url.search : null);
	});
	const back = $derived(backHref(from, page.data.hubHome));

	let menuOpen = $state(false);
	let tryOpen = $state(false);
	let tryJob = $state<TryJob>('any');

	// The home and Creative heroes and the /try closing band are dark and run under the corners,
	// so they are white there.
	const onDark = $derived(['/', '/creative', '/try'].includes(page.url.pathname));

	// Any plain click on a link to /try opens the dialog instead. One listener for the whole
	// public shell, so a block, the Menu and the footer all work without knowing about it.
	function onclick(e: MouseEvent) {
		const a = (e.target as Element | null)?.closest?.('a');
		if (!a || !shouldOpenTry(e, a, page.url.pathname)) return;
		// Capture phase, so the router (which also listens for link clicks) never sees it.
		e.preventDefault();
		e.stopPropagation();
		tryJob = jobFromHref(a.getAttribute('href'));
		menuOpen = false;
		tryOpen = true;
	}
</script>

<svelte:window onclickcapture={onclick} />

<a href="#main" class="skip">Skip to the page</a>
<div class="shell">
	<TopLine {onDark} {back} />
	<main id="main" tabindex="-1" class:home={onDark}>
		{@render children()}
	</main>
	<Closing {back} />
</div>
<Dock bind:menuOpen {back} />
<TryDialog bind:open={tryOpen} job={tryJob} />
<ShortcutHelp />

<style>
	/* A field or anchor scrolled into view stops above the Dock, never under it. */
	:global(html:has(.shell)) {
		scroll-padding-bottom: var(--dock-clear);
	}
	.skip {
		position: absolute;
		left: 12px;
		top: -100px;
		z-index: 50;
		padding: 12px 18px;
		border-radius: var(--r-pill);
		background: var(--sf);
		color: var(--acc);
		font-weight: 700;
		box-shadow: var(--e-3);
	}
	.skip:focus {
		top: 12px;
	}
	.shell {
		display: flex;
		flex-direction: column;
		min-height: 100dvh;
		background: var(--bg);
	}
	main {
		flex: 1;
		display: flex;
		flex-direction: column;
		min-width: 0;
		outline: none;
		/* Full-bleed bands inside the page frame never make the page scroll sideways. */
		overflow-x: clip;
	}
	/* Reading content keeps to --public-max in the middle; heroes and bands run full width.
	   The first block clears the corners; on the home page the hero runs under them instead. */
	main > :global(.page-wrap) {
		width: 100%;
		max-width: var(--public-max);
		margin-inline: auto;
		padding: var(--s-10) var(--public-pad) var(--s-12);
		gap: var(--s-8);
	}
	/* Inner pages breathe: big sections, a lot of space between them. */
	main > :global(.page-wrap[data-rhythm='inner']) {
		gap: clamp(var(--s-12), 8vw, 7rem);
		padding-block: var(--s-12) clamp(var(--s-12), 8vw, 7rem);
	}
	/* Self-spaced bands (staged statement, jobs story, hub preview) carry their own padding. */
	main > :global(.page-wrap[data-rhythm='flush']) {
		gap: 0;
		padding-block: 0;
	}
	main > :global(.page-wrap[data-rhythm='inner']:first-child),
	main > :global(.page-wrap:first-child) {
		padding-top: calc(var(--topline-h) + var(--s-6));
	}
	/* Phones: while the Watch lamp sits under the brand, a light page starts below it. */
	@media (max-width: 479px) {
		.shell:has(:global(header.top:not(.dark) a.watch)) > main > :global(.page-wrap:first-child) {
			padding-top: calc(var(--topline-h) + var(--tap) + var(--s-4));
		}
	}
	/* The footer sits at the foot of a short page. */
	.shell > :global(.foot) {
		margin-top: auto;
	}
</style>
