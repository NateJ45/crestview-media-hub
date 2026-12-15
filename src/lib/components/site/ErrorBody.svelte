<script lang="ts">
	// An error page's words, buttons and places, drawn inside the public shell by +error.svelte, on the public spacing scale
	// (--pub-* only). A 404 says the link may be old and lists the places that really exist, taken
	// from the Dock and the Menu so nothing is typed twice; someone signed in gets Search and the
	// hub's likeliest places instead. 403 is the leaders-only page. A 500 says it was our side and
	// who to tell, by the leaders' names from Setup, never a name typed here. Focus moves to the
	// heading, so a keyboard or screen reader lands on what happened. DESIGN.md "Error pages".
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import Icon from '#lib/components/Icon.svelte';
	import { openSearch } from '#lib/components/wiki/search-state.svelte.js';
	import Button from '#lib/components/ui/Button.svelte';
	import { dockItems, morePages } from '#lib/content/hub.js';
	import { coordinatorList, tryHref } from '#lib/content/involved.js';

	type Place = { href: string; label: string; blurb?: string };

	const signedIn = $derived(Boolean(page.data.signedIn));
	const who = $derived(coordinatorList(page.data.coordinators) || 'a leader');
	// The public places: home's sections from the Dock (Join is the form, which "Try a Sunday"
	// opens), the Menu's pages, then the form and sign in.
	const publicPlaces: Place[] = [
		...dockItems.filter((d) => d.section !== 'join').map(({ href, label }) => ({ href, label })),
		...morePages,
		{ href: tryHref, label: 'Try a Sunday' },
		{ href: '/sign-in', label: 'Team sign in' }
	];
	// The person's real home (hub-home.ts): My Sundays on the rota, their own page off it (the
	// Worship workspace, Church overview, the social desk...), never a page that bounces them.
	const home = $derived((page.data.hubHome as string | null | undefined) ?? '/my');
	const onRota = $derived(home === '/my');
	const homeLabel = $derived(onRota ? 'Back to your Sundays' : 'Back to your page');
	const hubPlaces = $derived<Place[]>(
		onRota
			? [
					{ href: '/my', label: 'My Sundays', blurb: 'Your jobs and checklist' },
					{ href: '/my/schedule/next', label: 'This Sunday', blurb: "Who's on and the order" },
					{ href: '/wiki', label: 'Guides', blurb: 'How to do each job' }
				]
			: [
					{ href: home, label: 'Your page', blurb: 'Where you land when you sign in' },
					{ href: '/wiki', label: 'Guides', blurb: 'How to do each job' }
				]
	);
	const places = $derived(page.status === 404 ? (signedIn ? hubPlaces : publicPlaces) : []);

	const words = $derived(
		page.status === 403
			? page.error?.adminOnly
				? {
						title: "For the hub's admins",
						lede: "This part of the hub is for the hub's admins.",
						body: `If you think you should have it, ask ${who}.`
					}
				: {
						title: 'For leaders only',
						lede: 'This part of the hub is for the rota leaders.',
						body: `If you think you should have it, ask ${who}.`
					}
			: page.status === 404
				? {
						title: 'We cannot find that page',
						lede: signedIn
							? 'The link may be old. Search the hub, or try one of these.'
							: 'The link may be old. These are the places that exist.',
						body: ''
					}
				: {
						title: 'Something went wrong',
						lede: 'Something went wrong on our side. Nothing you did.',
						body: `Please try again in a minute. If it keeps happening, tell ${who}.`
					}
	);

	let heading = $state<HTMLHeadingElement>();
	onMount(() => heading?.focus({ preventScroll: true }));
</script>

<svelte:head><title>{words.title} · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap err" class:split={places.length > 0}>
	<div class="say">
		<h1 class="pub-display-2" tabindex="-1" bind:this={heading}>{words.title}</h1>
		<p class="lede">{words.lede}</p>
		{#if words.body}<p class="body">{words.body}</p>{/if}
		<div class="acts">
			{#if page.status === 403}
				<Button href={home} size="lg">{homeLabel}</Button>
				<Button href="/" variant="secondary" size="lg">Back to home</Button>
			{:else if page.status === 404 && signedIn}
				<Button icon="search" size="lg" onclick={() => openSearch()}>Search the hub</Button>
				<Button href="/" variant="secondary" size="lg">Back to home</Button>
			{:else}
				<Button href="/" size="lg">Back to home</Button>
			{/if}
		</div>
	</div>
	{#if places.length}
		<nav class="places" aria-label="Places that exist">
			<ul>
				{#each places as p (p.href)}
					<li>
						<a href={p.href}>
							<span class="pl">{p.label}</span>
							{#if p.blurb}<span class="pb">{p.blurb}</span>{/if}
							<Icon name="arrow-right" size={18} />
						</a>
					</li>
				{/each}
			</ul>
		</nav>
	{/if}
</div>

<style>
	.err {
		color: var(--pub-ink);
	}
	.say {
		display: grid;
		justify-items: start;
		gap: var(--pub-stack-1);
		max-width: 40rem;
		min-width: 0;
	}
	h1 {
		overflow-wrap: break-word;
	}
	h1:focus {
		outline: none;
	}
	.lede {
		margin: 0;
		font-size: var(--pub-lede);
		line-height: var(--lh-body);
		color: var(--ink2);
		text-wrap: pretty;
	}
	.body {
		margin: 0;
		line-height: var(--lh-body);
		color: var(--ink2);
	}
	.acts {
		justify-self: stretch;
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
		margin-top: var(--s-2);
	}
	/* Phones: each button the full width, a thumb tall. */
	@media (max-width: 719.98px) {
		.acts :global(.btn) {
			flex: 1 0 100%;
			min-height: var(--btn-h-lg);
		}
	}
	/* The places: one ruled row each, the whole row the link. */
	.places ul {
		list-style: none;
		margin: 0;
		padding: 0;
		border-top: 1px solid var(--pub-rule);
	}
	.places a {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--row-list);
		padding-block: var(--s-3);
		border-bottom: 1px solid var(--pub-rule);
		color: var(--pub-ink);
		text-decoration: none;
	}
	.pl {
		font-weight: var(--w-semi);
	}
	.pb {
		color: var(--pub-quiet);
		font-size: var(--t-sm);
	}
	.places a :global(svg) {
		flex: none;
		margin-left: auto;
		color: var(--pub-quiet);
		transition: transform var(--dur-1) var(--ease-out);
	}
	@media (hover: hover) {
		.places a:hover .pl {
			text-decoration: underline;
			text-underline-offset: 0.2em;
		}
		.places a:hover :global(svg) {
			transform: translateX(var(--s-1));
		}
	}
	.places a:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	/* Under 480px a blurb sits under its name, so the row never squeezes. */
	@media (max-width: 479.98px) {
		.places a {
			display: grid;
			grid-template-columns: minmax(0, 1fr) auto;
			gap: 0 var(--s-3);
		}
		.pb {
			grid-row: 2;
		}
		.places a :global(svg) {
			grid-row: 1 / span 2;
			grid-column: 2;
			align-self: center;
		}
	}
	@media (min-width: 1024px) {
		.split {
			display: grid;
			grid-template-columns: minmax(0, 6fr) minmax(0, 5fr);
			align-items: start;
			gap: var(--pub-stack-3);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.places a :global(svg) {
			transition: none;
		}
	}
</style>
