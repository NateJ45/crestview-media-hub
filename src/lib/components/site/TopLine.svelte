<script lang="ts">
	// The public pages' top: two corners laid over the page, not a bar. Left, the brand; right,
	// the way into the team area and "Try a Sunday". Scroll down past 80px and they slide away;
	// scroll up and they come back as small frosted pills. On the home page the hero runs under
	// them (`onDark`: white text); elsewhere they are ink on the page. See docs/DESIGN.md
	// "Public shell".
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import StatusLamp from '#lib/components/ui/StatusLamp.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { watchPill } from '#lib/service-status.js';
	import { tryHref } from '#lib/content/involved.js';
	import Logo from './Logo.svelte';
	import { nextCorners, type Corners } from './helpers.js';

	let { onDark = false }: { onDark?: boolean } = $props();

	const signedIn = $derived(Boolean(page.data.signedIn));
	const onTry = $derived(page.url.pathname.startsWith('/try'));
	const onTeam = $derived(
		page.url.pathname.startsWith('/team') || page.url.pathname.startsWith('/sign-in')
	);

	let corners = $state<Corners>('top');
	// On a Sunday morning "For the team" gives way to Watch live: the lamp is lit only by
	// the church clock (service-status.ts), checked every 30 seconds once the page is open.
	let now = $state<Date | null>(null);
	onMount(() => {
		now = new Date();
		const t = setInterval(() => (now = new Date()), 30_000);
		let last = window.scrollY;
		let frame = 0;
		const onScroll = () => {
			if (frame) return;
			frame = requestAnimationFrame(() => {
				frame = 0;
				const y = Math.max(0, window.scrollY);
				corners = nextCorners(corners, last, y);
				last = y;
			});
		};
		window.addEventListener('scroll', onScroll, { passive: true });
		return () => {
			clearInterval(t);
			window.removeEventListener('scroll', onScroll);
			if (frame) cancelAnimationFrame(frame);
		};
	});
	const watch = $derived(now && page.data.sunday ? watchPill(now, page.data.sunday) : null);
</script>

<header class="top" class:dark={onDark} data-corners={corners}>
	<div class="corner left" inert={corners === 'hidden'}>
		<a href="/" class="brand" aria-label="Crestview Media Team, home">
			<Logo height={26} white={onDark} />
			<span class="team">Media Team</span>
		</a>
	</div>
	<div class="corner right" inert={corners === 'hidden'}>
		{#if signedIn}
			<a href="/my" class="link"><Icon name="calendar" size={18} />My Sundays</a>
		{:else if watch}
			<a href="/watch" class="link watch" aria-label="{watch.label}, open the live stream">
				<StatusLamp state={watch.state} label={watch.label} />
			</a>
		{:else}
			<a href="/team" class="link" aria-current={onTeam ? 'page' : undefined}>For the team</a>
		{/if}
		{#if !onTry}
			<a href={tryHref} class="cta">
				Try a Sunday<Icon name="arrow-right" size={18} stroke={2.2} />
			</a>
		{/if}
	</div>
</header>

<style>
	.top {
		position: fixed;
		inset: 0 0 auto 0;
		z-index: 30;
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--s-3);
		padding: var(--s-3) var(--public-pad);
		pointer-events: none;
		color: var(--ink);
	}
	.top.dark {
		color: #ffffff;
	}
	.corner {
		pointer-events: auto;
		display: flex;
		align-items: center;
		gap: var(--s-1);
		min-height: calc(var(--tap) + var(--s-2));
		padding: 0 var(--s-2);
		border-radius: var(--r-pill);
		min-width: 0;
		transition:
			transform var(--dur-3) var(--ease-out),
			opacity var(--dur-2) var(--ease-out),
			background-color var(--dur-2) var(--press);
	}
	.left {
		view-transition-name: topline-left;
	}
	.right {
		view-transition-name: topline-right;
	}
	/* Hidden on the way down; back as frosted pills on the way up. */
	[data-corners='hidden'] .corner {
		transform: translateY(-140%);
		opacity: 0;
		pointer-events: none;
	}
	[data-corners='pills'] .corner {
		/* Prefixed line first: the build's CSS minifier keeps only the last of the pair. */
		-webkit-backdrop-filter: blur(14px) saturate(1.2);
		backdrop-filter: blur(14px) saturate(1.2);
		background: color-mix(in srgb, var(--chrome) 88%, transparent);
		color: #ffffff;
		box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.14);
	}
	.brand {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--tap);
		color: inherit;
		text-decoration: none;
	}
	.team {
		font-size: var(--t-sm);
		font-weight: 700;
		white-space: nowrap;
		padding-left: var(--s-3);
		border-left: 1px solid currentColor;
		line-height: 1.2;
	}
	.link {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
		padding: 0 var(--s-3);
		border-radius: var(--r-pill);
		color: inherit;
		font-size: var(--t-sm);
		font-weight: 600;
		text-decoration: none;
		white-space: nowrap;
	}
	.link:hover,
	.link[aria-current='page'] {
		text-decoration: underline;
		text-underline-offset: 5px;
	}
	.watch {
		text-decoration: none;
	}
	.cta {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
		padding: 0 var(--s-4);
		border-radius: var(--r-pill);
		background: var(--acc);
		color: var(--sf);
		font-size: var(--t-sm);
		font-weight: 700;
		text-decoration: none;
		white-space: nowrap;
	}
	.cta:hover {
		transform: translateY(-1px);
	}
	.dark .cta,
	[data-corners='pills'] .cta {
		background: #ffffff;
		color: #032868;
	}
	/* The corners sit on dark in these cases; the focus ring must too. */
	.dark :focus-visible,
	[data-corners='pills'] :focus-visible {
		outline-color: #ffffff;
	}
	[data-corners='pills'] .cta:focus-visible {
		outline-color: var(--side-mark);
	}
	@media (max-width: 479px) {
		.team {
			display: none;
		}
		/* Room for the logo and the one action; the Menu has the team link. */
		.link:not(.watch) {
			display: none;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.corner {
			transition: opacity var(--dur-2) linear;
		}
		[data-corners='hidden'] .corner {
			transform: none;
		}
		.cta:hover {
			transform: none;
		}
	}
</style>
