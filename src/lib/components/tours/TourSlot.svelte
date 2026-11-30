<script lang="ts">
	// What a page header carries for tours: the "?" that starts this page's tour, and the one
	// small "New here?" card the first time (or "What's new here" after the page changed). The
	// card is part of the header, drawn with the page, so it covers nothing and nothing shifts.
	// It is decided once per view: it can go, but it never pops up later.
	import { onMount, untrack } from 'svelte';
	import { browser } from '$app/env';
	import { page } from '$app/state';
	import Button from '../ui/Button.svelte';
	import IconButton from '../ui/IconButton.svelte';
	import Icon from '../Icon.svelte';
	import { leave } from '#lib/motion.js';
	import { railWorkspace } from '#lib/top-rail.js';
	import { offerFor, offerKind, promptAllowed, toursFor, type Offer } from '#lib/tours/rules.js';
	import { tourKey } from '#lib/tours/registry.js';
	import { findTarget } from '#lib/tours/screen.js';
	import { tourStore } from '#lib/tours/store.svelte.js';
	import { overlays } from '#lib/overlays.svelte.js';
	import type { TourState } from '#lib/tours/types.js';

	/** Focused editors have no page header: the "?" sits in their bar and the card under it. */
	let { part = 'both' }: { part?: 'both' | 'help' | 'card' } = $props();

	const server = $derived(page.data.tours as TourState | undefined);
	const roles = $derived(page.data.myRoles);
	const path = $derived(page.url.pathname);
	const view = $derived(server ? tourStore.view(server) : null);
	// Nothing tour-related is drawn while a live run is on screen, the "?" included.
	const runOn = $derived(!!(page.data as { rail?: { live?: unknown } }).rail?.live || !!view?.live);

	function decide(present: (key: string) => boolean): Offer | null {
		if (!server) return null;
		if (browser && !promptAllowed(Date.now(), page.url.pathname, tourStore.last)) return null;
		const now = tourStore.view(server);
		return offerFor(
			page.url.pathname,
			railWorkspace(page.data.myRoles, page.url.pathname),
			page.data.myRoles,
			now,
			present
		);
	}

	let offer = $state.raw<Offer | null>(untrack(() => decide(() => false)));
	let hasTour = $state(false);

	function look() {
		const here = toursFor(path, roles);
		hasTour = here.some((t) => t.steps.some((s) => s.target && findTarget(s.target)));
	}

	onMount(() => {
		// Once the page is drawn: the caller's tour needs its button on screen.
		const t = setTimeout(() => {
			look();
			const better = untrack(() => decide((key) => !!findTarget(key)));
			if (better?.tour.needs && better.tour.id !== offer?.tour.id) offer = better;
		}, 80);
		return () => clearTimeout(t);
	});

	let seenPath = untrack(() => page.url.pathname);
	$effect(() => {
		const now = path;
		untrack(() => {
			if (now === seenPath) return;
			seenPath = now;
			offer = decide((key) => !!findTarget(key));
			setTimeout(look, 80);
		});
	});

	const showing = $derived(
		!!offer &&
			!!view &&
			!view.off &&
			!view.live &&
			!tourStore.running &&
			offerKind(view.seen, tourKey(offer.tour.id), offer.tour.version) !== null
	);
	$effect(() => {
		if (showing && part !== 'help') untrack(() => tourStore.prompted(path));
	});

	// A place in the overlay queue while the card wants to show; it yields (keeping its room, so
	// nothing shifts) to a toast or a tour step, and a moment waits for it.
	$effect(() => {
		if (showing && part !== 'help') return overlays.claim('invite');
	});
	const yielding = $derived(overlays.visible !== 'invite');

	// The "?" replays this page's own tour (the caller's one has its own card).
	function help() {
		const here = toursFor(path, roles).filter((t) =>
			t.steps.some((s) => s.target && findTarget(s.target))
		);
		const t = here.find((x) => !x.needs) ?? here[0];
		if (t) tourStore.start(t.id);
	}
</script>

{#if view && !view.off && !runOn}
	{#if hasTour && part !== 'card'}
		<span class="ask">
			<IconButton icon="help" label="Tour of this page" onclick={help} />
		</span>
	{/if}
	{#if showing && offer && part !== 'help'}
		<span
			class:card-row={part === 'card'}
			class:yield={yielding}
			inert={yielding || undefined}
			class="offer"
			role="group"
			aria-label="Page tour"
			data-tour-offer
			out:leave
		>
			<span class="words">
				<Icon name="info" size={18} stroke={2.4} />
				<span>
					<strong>{offer.changed ? "What's new here" : 'New here?'}</strong>
					Take the 30-second tour
				</span>
			</span>
			<span class="acts">
				<Button size="sm" onclick={() => offer && tourStore.start(offer.tour.id)}>Start</Button>
				<Button size="sm" variant="quiet" onclick={() => offer && tourStore.notNow(offer.tour.id)}>
					Not now
				</Button>
			</span>
		</span>
	{/if}
{/if}

<style>
	.offer.yield {
		visibility: hidden;
	}
	.offer.card-row {
		display: flex;
		margin: var(--s-2) var(--gutter) 0;
	}
	/* The "?" sits on the title's line without making it any taller. */
	.ask {
		display: inline-flex;
		align-self: center;
		margin-block: calc(-1 * var(--s-3));
	}
	.offer {
		order: 1;
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		align-self: center;
		gap: var(--s-1) var(--s-3);
		min-width: 0;
		padding: 2px 2px 2px var(--s-3);
		border-radius: var(--r-md);
		background: var(--accbg);
		color: var(--ink);
		font-size: var(--t-sm);
		margin-block: calc(-1 * var(--s-1));
	}
	.words {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-width: 0;
	}
	.words :global(svg) {
		flex: none;
		color: var(--acc);
	}
	.acts {
		display: inline-flex;
		gap: var(--s-1);
		margin-left: auto;
	}
	@media (max-width: 639.98px) {
		/* A row of its own under the title, the whole width. */
		.offer {
			flex-basis: 100%;
			margin-block: var(--s-1) 0;
			padding: var(--s-1) var(--s-1) var(--s-1) var(--s-3);
		}
	}
</style>
