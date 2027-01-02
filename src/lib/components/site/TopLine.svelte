<script lang="ts">
	// The public pages' top: two corners laid over the page, not a bar. Left, the brand; right,
	// "Try a Sunday" (from 480px), Watch live on a Sunday, and always "Team sign in"
	// ("Back to the hub" when signed in). Scroll down past 80px and the brand and the extras slide
	// away; scroll up and they come back as small frosted pills. The sign-in control never
	// hides while it is the only way in: it gains its own pill and, while reading down, folds to its
	// icon (scrolled state), and it steps aside only while the closing shows the same link. On the home page the hero runs under them (`onDark`:
	// white text); elsewhere they are ink on the page. See docs/DESIGN.md "Public shell".
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import StatusLamp from '#lib/components/ui/StatusLamp.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { watchPill } from '#lib/service-status.js';
	import { tryHref } from '#lib/content/involved.js';
	import Logo from './Logo.svelte';
	import { editSlugFor, FILM_PAGES, nextCorners, type Corners } from './helpers.js';

	let {
		onDark = false,
		back = null,
		menu = false,
		menuOpen = $bindable(false)
	}: {
		onDark?: boolean;
		back?: string | null;
		/** A page with no Dock: the Menu is a button here instead (Dock.svelte draws its panel). */
		menu?: boolean;
		menuOpen?: boolean;
	} = $props();

	// On the film pages (home and the three team pages) the hero already carries "Try a Sunday"
	// (and the corner's copy shows only at the top, beside it), so the corner leaves it out there.
	const onTry = $derived(
		page.url.pathname.startsWith('/try') || FILM_PAGES.includes(page.url.pathname)
	);
	// Signed-in editors (root layout `canEditPages`) get a quiet "Edit this page" on the five
	// editable pages: beside the Watch lamp, never a second lead element.
	const editSlug = $derived(page.data.canEditPages ? editSlugFor(page.url.pathname) : null);
	const onSignIn = $derived(page.url.pathname.startsWith('/sign-in'));

	let corners = $state<Corners>('top');
	// On a Sunday morning Watch live joins the corner: the lamp is lit only by the church
	// clock (service-status.ts), checked every 30 seconds once the page is open.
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
	// The closing carries this very link: while that one is on screen, clear of the Dock, this one would
	// only lie over the closing's words.
	let twin = $state(false);
	$effect(() => {
		void page.url.pathname;
		twin = false;
		const own = document.querySelector('[data-signin-twin]');
		if (!own) return;
		const io = new IntersectionObserver(([e]) => (twin = e.isIntersecting), {
			rootMargin: '0px 0px -72px 0px'
		});
		io.observe(own);
		return () => io.disconnect();
	});
	const watch = $derived(now && page.data.sunday ? watchPill(now, page.data.sunday) : null);
</script>

<header class="top" class:dark={onDark} data-corners={corners}>
	<div class="corner left hides" inert={corners === 'hidden'}>
		<a href="/" class="brand" aria-label="Crestview Media &amp; Worship, home">
			<Logo height={34} white={onDark} />
		</a>
	</div>
	<div class="end">
		<div class="corner extras hides" class:bare={!watch && !editSlug} inert={corners === 'hidden'}>
			{#if watch}
				<a href="/watch" class="link watch" aria-label="{watch.label}, open the live stream">
					<StatusLamp state={watch.state} label={watch.label} />
				</a>
			{/if}
			{#if !onTry}
				<a href={tryHref} class="cta pub-arrow-shift">
					<span>Try a Sunday</span><span class="end">
						<Icon name="arrow-right" size={18} stroke={2.2} />
					</span>
				</a>
			{/if}
			{#if editSlug}
				<a href="/admin/pages/{editSlug}?from=site" class="link edit">
					<Icon name="edit" size={18} />Edit this page
				</a>
			{/if}
		</div>
		<div class="corner keep" class:two={menu} class:aside={twin && corners !== 'top'}>
			{#if back}
				<a href={back} class="signin">
					<Icon name="arrow-left" size={18} /><span class="w">Back to the hub</span>
				</a>
			{:else if !(menu && onSignIn)}
				<a href="/sign-in" class="signin" aria-current={onSignIn ? 'page' : undefined}>
					<Icon name="user" size={18} /><span class="w">Team sign in</span>
				</a>
			{/if}
			{#if menu}
				<button
					type="button"
					class="signin"
					data-menu-button
					aria-haspopup="dialog"
					aria-expanded={menuOpen}
					onclick={() => (menuOpen = true)}
				>
					<Icon name="menu" size={18} /><span class="w">Menu</span>
				</button>
			{/if}
		</div>
	</div>
</header>

<style>
	.top {
		position: fixed;
		/* --above-top: a strip pinned above the corners (the editor's preview bar). */
		inset: var(--above-top, 0px) 0 auto 0;
		z-index: var(--z-top);
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--s-3);
		padding: var(--s-3) var(--pub-gutter);
		pointer-events: none;
		color: var(--ink);
	}
	.top.dark {
		color: var(--white);
	}
	.corner {
		pointer-events: auto;
		display: flex;
		align-items: center;
		gap: var(--s-1);
		min-height: calc(var(--tap) + var(--s-2));
		padding: 0 var(--s-1);
		border-radius: var(--r-pill);
		min-width: 0;
		transition:
			transform var(--dur-3) var(--ease-out),
			opacity var(--dur-2) var(--ease-out),
			background-color var(--dur-2) var(--press);
	}
	.end {
		display: flex;
		align-items: flex-start;
		justify-content: flex-end;
		gap: var(--s-2);
		min-width: 0;
	}
	.left {
		view-transition-name: topline-left;
	}
	.end {
		view-transition-name: topline-right;
	}
	/* Hidden on the way down; back as frosted pills on the way up. Never the sign-in. */
	[data-corners='hidden'] .hides {
		transform: translateY(-140%);
		opacity: 0;
		pointer-events: none;
	}
	[data-corners='pills'] .hides,
	[data-corners='pills'] .keep,
	[data-corners='hidden'] .keep {
		/* Prefixed line first: the build's CSS minifier keeps only the last of the pair. */
		-webkit-backdrop-filter: blur(14px) saturate(1.2);
		backdrop-filter: blur(14px) saturate(1.2);
		background: color-mix(in srgb, var(--chrome) 88%, transparent);
		color: var(--white);
		box-shadow: 0 0 0 var(--ring-w-1) color-mix(in srgb, var(--white) 14%, transparent);
	}
	/* The brand pill: room inside the rounded ends so the logo doesn't touch them. */
	[data-corners='pills'] .left,
	[data-corners='hidden'] .left {
		padding-inline: var(--s-3) var(--s-4);
	}
	/* Phones: content scrolls under the corners, so the pills are solid there (no words showing
	   through). */
	@media (max-width: 719.98px) {
		[data-corners='pills'] .hides,
		[data-corners='pills'] .keep,
		[data-corners='hidden'] .keep {
			background: var(--chrome);
		}
		/* The wordmark waits for the top of the page (Round 2): on the way back up it would sit
		   over the heading the visitor is reading. Only the sign-in pill returns mid-page; the
		   wordmark is back within 80px of the top, and the Menu's own row still reaches home. */
		[data-corners='pills'] .left {
			transform: translateY(-140%);
			opacity: 0;
			pointer-events: none;
			visibility: hidden;
		}
	}
	/* The closing's own link is on screen: this one rests, out of the tab order too, and comes back the
	   moment that link is gone. Never while it holds the keyboard. With a Menu beside it only the link goes. */
	.keep.aside:not(.two, :focus-within) {
		opacity: 0;
		visibility: hidden;
		transform: translateY(-140%);
		transition:
			transform var(--dur-3) var(--ease-out),
			opacity var(--dur-2) var(--ease-out),
			visibility var(--dur-2);
	}
	.keep.aside.two a.signin:not(:focus-visible) {
		display: none;
	}
	/* Nothing in the extras: no empty pill. */
	[data-corners] .extras.bare:not(:has(a)) {
		display: none;
	}
	.brand {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--tap);
		color: inherit;
		text-decoration: none;
	}
	.link,
	.signin {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
		padding: 0 var(--s-3);
		border-radius: var(--r-pill);
		color: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		text-decoration: none;
		white-space: nowrap;
	}
	/* Two outlined pills side by side need air between them, or they read as one. */
	.two {
		gap: var(--s-2);
	}
	button.signin {
		border: 0;
		background: none;
		font-family: inherit;
		cursor: pointer;
	}
	/* An outlined pill at the top of the page, so it reads as a control; inside its frosted
	   pill once scrolled the outline is not needed. */
	.signin {
		box-shadow: inset 0 0 0 var(--ring-w-1h) currentColor;
	}
	/* Dense enough that white words keep 4.5:1 over the lightest frame of the film behind it. */
	.dark[data-corners='top'] .signin {
		background: color-mix(in srgb, var(--chrome) 72%, transparent);
	}
	[data-corners='pills'] .signin,
	[data-corners='hidden'] .signin {
		box-shadow: none;
	}
	/* Scrolled state (2026-12-05): while someone reads down the page the sign-in control folds to
	   its icon, a round button in the corner, so it no longer lies over headings and the controls
	   at a section's right edge. It never hides: the words stay in the link (its name for a
	   screen reader), come back on hover and keyboard focus, and return with the other corners
	   on the way up. Phones keep the round button on the way up too, as the wordmark waits there. */
	.signin .w {
		display: inline-block;
		max-width: 12em;
		overflow: hidden;
		transition:
			max-width var(--dur-3) var(--ease-out),
			opacity var(--dur-2) var(--ease-out);
	}
	.signin {
		/* Folded, it is still a full tap target: a circle, the icon in its middle. */
		min-width: var(--tap);
		justify-content: center;
		transition: gap var(--dur-3) var(--ease-out);
	}
	[data-corners='hidden'] .signin {
		gap: 0;
	}
	[data-corners='hidden'] .signin .w {
		max-width: 0;
		opacity: 0;
	}
	@media (max-width: 719.98px) {
		[data-corners='pills'] .signin {
			gap: 0;
		}
		[data-corners='pills'] .signin .w {
			max-width: 0;
			opacity: 0;
		}
	}
	@media (hover: hover) {
		[data-corners] .signin:hover {
			gap: var(--s-2);
		}
		[data-corners] .signin:hover .w {
			max-width: 12em;
			opacity: 1;
		}
	}
	[data-corners] .signin:focus-visible {
		gap: var(--s-2);
	}
	[data-corners] .signin:focus-visible .w {
		max-width: 12em;
		opacity: 1;
	}
	.signin:hover,
	.signin[aria-current='page'] {
		text-decoration: underline;
		text-underline-offset: 5px;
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
		font-weight: var(--w-bold);
		text-decoration: none;
		white-space: nowrap;
	}
	.dark .cta,
	[data-corners='pills'] .cta {
		background: var(--white);
		color: var(--chrome);
	}
	/* The corners sit on dark in these cases; the focus ring must too. */
	.dark :focus-visible,
	[data-corners='pills'] :focus-visible,
	[data-corners='hidden'] .keep :focus-visible {
		outline-color: var(--white);
	}
	[data-corners='pills'] .cta:focus-visible {
		outline-color: var(--side-mark);
	}
	/* Phones: the Dock's Join is the sign-up action, so the corner keeps the brand and the
	   sign-in; the Watch lamp sits under it and never pushes it aside. */
	@media (max-width: 479.98px) {
		.top {
			gap: var(--s-2);
		}
		/* Room for "Back to the hub" beside it at 320px. */
		.brand {
			--logo-fit: 28px;
		}
		.cta {
			display: none;
		}
		/* Under the brand, never beside the sign-in. */
		.extras {
			position: absolute;
			left: var(--pub-gutter);
			top: calc(var(--topline-h) + var(--s-1));
			padding: 0;
		}
		/* A dark hero has its own row there (Skip intro and Pause), so one row lower. */
		.dark .extras {
			top: calc(var(--topline-h) + var(--tap) + var(--s-3));
		}
		.extras.bare {
			display: none;
		}
	}
	/* The brand, the sign-in and the Menu on a narrow phone: the sign-in folds to its icon, as it
	   does while reading down a page, and keeps its words for a screen reader. */
	@media (max-width: 479.98px) {
		.two a.signin {
			gap: 0;
		}
		.two a.signin .w {
			max-width: 0;
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.corner {
			transition: opacity var(--dur-2) linear;
		}
		[data-corners='hidden'] .hides,
		.keep.aside:not(.two, :focus-within) {
			transform: none;
		}
		.signin,
		.signin .w {
			transition: none;
		}
	}
</style>
