<script lang="ts">
	// What a page carries for tours: the "?" that starts this page's tour (on the title row,
	// right after the title), and the one slim "New here?" strip the first time (or "What's new
	// here" after the page changed). The strip is a row of its own UNDER the page header, never
	// inside it, drawn with the page, so it covers nothing and nothing shifts. It is decided once
	// per view: it can go, but it never pops up later. docs/DESIGN.md "Page header".
	import { onMount, untrack } from 'svelte';
	import { browser } from '$app/env';
	import { page } from '$app/state';
	import { preferFor } from '#lib/frame-space.svelte.js';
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
	import { frameValue } from '#lib/frame-stream.svelte.js';
	import type { TourState } from '#lib/tours/types.js';

	/** `help`: the "?" alone (title rows, editor bars). `strip`: the invitation as a row under a
	 *  page header. `card`: the same row inset by the gutter, under a focused editor's bar.
	 *  `both`: the two together, inline (older callers). */
	let { part = 'both' }: { part?: 'both' | 'help' | 'card' | 'strip' } = $props();

	const server = $derived(page.data.tours as TourState | undefined);
	const roles = $derived(page.data.myRoles);
	const path = $derived(page.url.pathname);
	const view = $derived(server ? tourStore.view(server) : null);
	// Nothing tour-related is drawn while a live run is on screen, the "?" included.
	const runOn = $derived(!!frameValue<{ live?: unknown }>(page.data, 'rail')?.live || !!view?.live);

	function decide(present: (key: string) => boolean): Offer | null {
		// No invitations in a child's hub: they are the guardian's to take in their own.
		if (!server || page.data.acting) return null;
		if (browser && !promptAllowed(Date.now(), page.url.pathname, tourStore.last)) return null;
		const now = tourStore.view(server);
		return offerFor(
			page.url.pathname,
			railWorkspace(page.data.myRoles, page.url.pathname, preferFor(page.data)),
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
	{#if hasTour && (part === 'help' || part === 'both')}
		<span class="ask">
			<IconButton icon="help" label="Tour of this page" onclick={help} />
		</span>
	{/if}
	{#if showing && offer && part !== 'help'}
		<span
			class:card-row={part === 'card'}
			class:strip={part === 'strip' || part === 'card'}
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
					<span class="sub">Take the 30-second tour of this page</span>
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
	/* The "?" sits on the title's line without making it any taller. */
	.ask {
		display: inline-flex;
		flex: none;
		align-self: center;
		margin-block: calc(-1 * var(--s-3));
	}
	.offer {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-3);
		min-width: 0;
		padding: var(--s-h) var(--s-h) var(--s-h) var(--s-3);
		border-radius: var(--r-sm);
		background: var(--accbg);
		color: var(--ink);
		font-size: var(--t-sm);
	}
	/* A slim full-width row of its own: words on the left, the two buttons on the right, a
	   short accent bar at the left edge so it reads as a note about the page, not content. */
	.offer.strip {
		display: flex;
		position: relative;
		min-height: var(--tap);
		padding: var(--s-1) var(--s-1) var(--s-1) var(--s-4);
		margin: 0 0 var(--s-2);
		box-shadow: inset 0 0 0 var(--ring-w-1) color-mix(in srgb, var(--acc) 18%, transparent);
	}
	.offer.strip::before {
		content: '';
		position: absolute;
		left: 0;
		top: var(--s-2h);
		bottom: var(--s-2h);
		width: 3px;
		border-radius: 0 var(--r-hair) var(--r-hair) 0;
		background: var(--acc);
	}
	.offer.card-row {
		margin: var(--s-2) var(--gutter) 0;
	}
	.words {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-width: 0;
	}
	.words > span {
		display: inline-flex;
		flex-wrap: wrap;
		gap: 0 var(--s-2);
		min-width: 0;
	}
	.sub {
		color: var(--ink2);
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
	/* A phone: one compact line that never pushes the page's hero below the fold (2026-12-03):
	   no tint or edge, "New here?" and the two buttons, the longer sentence kept for screen
	   readers only. */
	@media (max-width: 639.98px) {
		.offer.strip {
			flex-wrap: nowrap;
			min-height: var(--tap);
			padding: 0;
			margin: 0 0 var(--s-1);
			background: transparent;
			box-shadow: none;
		}
		.offer.strip::before {
			display: none;
		}
		.offer.strip .sub {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
		.offer.strip .words {
			white-space: nowrap;
		}
	}
</style>
