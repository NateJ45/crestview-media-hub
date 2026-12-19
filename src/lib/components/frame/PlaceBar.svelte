<script lang="ts">
	// The places as words in the navy top bar, from 1024px (docs/DESIGN.md "Main places"): My
	// Schedule, Services, Academy, People, from the list the phone bar draws too (main-nav.ts).
	// Resting the mouse on Services, or moving to it with the keyboard, lists the dates opened
	// lately (recent-dates.ts). It is a shortcut only: pressing Services opens every date, which is
	// what a finger gets, so touch never depends on it. Escape puts it away; it stays while the
	// pointer is on it.
	import { navigating, page } from '$app/state';
	import { afterNavigate } from '$app/navigation';
	import { onMount } from 'svelte';
	import { barPlaces, placeOf } from '#lib/main-nav.js';
	import { contextMenu, linkMenu } from '../ui/context-menu.svelte.js';
	import { navTour } from '#lib/tours/nav-keys.js';
	import { preloadData, shownPath } from '#lib/nav-pending.js';
	import { recentDates } from '#lib/recent-dates.svelte.js';
	import { dayDate } from '#lib/team.js';
	import { rise, slideMark } from '#lib/motion.js';

	let { shared = false }: { shared?: boolean } = $props();

	// The pressed place is current at once, while its page is still on its way (nav-pending.ts).
	const path = $derived(shownPath(page.url.pathname, navigating.to?.url.pathname));
	const roles = $derived(page.data.myRoles);
	const places = $derived(barPlaces(roles));
	const lit = $derived(placeOf(roles, path));

	let peek = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;
	let quiet = false;
	function set(to: boolean, wait: number) {
		clearTimeout(timer);
		timer = setTimeout(() => (peek = to), wait);
	}
	onMount(() => {
		recentDates.load();
		recentDates.note(page.url.pathname, !shared);
		return () => clearTimeout(timer);
	});
	afterNavigate(({ to }) => {
		clearTimeout(timer);
		peek = false;
		if (to) recentDates.note(to.url.pathname, !shared);
	});
</script>

<svelte:window
	onkeydown={(e) => {
		if (e.key !== 'Escape' || !peek) return;
		clearTimeout(timer);
		// The list is about to go: focus inside it returns to its place, without opening it again.
		const at = document.activeElement?.closest('.peek')?.parentElement;
		quiet = true;
		at?.querySelector<HTMLElement>('.link')?.focus();
		quiet = false;
		peek = false;
	}}
/>

<nav
	aria-label="Places"
	data-sveltekit-preload-code="viewport"
	use:slideMark={{ key: path, mark: '.mark', glide: !!navigating.to }}
>
	<ul class="places">
		{#each places as p (p.id)}
			{@const on = p.id === lit}
			{@const peeks = p.id === 'services'}
			<li
				onpointerenter={peeks ? (e) => e.pointerType === 'mouse' && set(true, 150) : undefined}
				onpointerleave={peeks ? (e) => e.pointerType === 'mouse' && set(false, 250) : undefined}
				onfocusin={peeks
					? (e) => !quiet && (e.target as HTMLElement).matches(':focus-visible') && set(true, 0)
					: undefined}
				onfocusout={peeks
					? (e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && set(false, 0)
					: undefined}
			>
				<a
					href={p.href}
					class="link press"
					class:on
					aria-current={on ? 'page' : undefined}
					data-tour={navTour(p.href) ?? p.tour}
					data-sveltekit-preload-data={preloadData(p.href)}
					use:contextMenu={() => linkMenu(p.label, p.href)}
				>
					{#if on}<span class="mark" aria-hidden="true"></span>{/if}{p.label}
				</a>
				{#if peeks && peek}
					<div class="peek" transition:rise={{ y: -4 }}>
						{#if recentDates.list.length}
							<p id="recent-dates">Recently opened</p>
							<ul aria-labelledby="recent-dates">
								{#each recentDates.list as d (d)}
									<li><a href="/my/schedule/{d}">{dayDate(d)}</a></li>
								{/each}
							</ul>
						{/if}
						<a href="/my/schedule/next">Next service</a>
						<a href={p.href}>All services</a>
					</div>
				{/if}
			</li>
		{/each}
	</ul>
</nav>

<style>
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.places {
		display: flex;
		gap: var(--s-1);
	}
	.places > li {
		position: relative;
	}
	.link {
		position: relative;
		isolation: isolate;
		display: flex;
		align-items: center;
		min-height: var(--btn-h);
		padding: 0 var(--s-3);
		border-radius: var(--r-sm);
		color: var(--brand-band-ink2);
		font-size: var(--t-base);
		text-decoration: none;
		white-space: nowrap;
		transition:
			background-color var(--dur-1) var(--press),
			color var(--dur-1) var(--press);
	}
	.link:hover {
		background: var(--brand-band-hover);
		color: var(--brand-band-ink);
	}
	.link.on {
		color: var(--brand-band-ink);
	}
	.link:focus-visible {
		outline: 3px solid var(--brand-band-ink);
		outline-offset: -3px;
	}
	/* The lit place: a paler pill with a line under the word, so it is never colour alone. One named
	   element, so it glides to the new place on a page change. */
	.mark {
		position: absolute;
		inset: 0;
		z-index: -1;
		border-radius: inherit;
		background: var(--brand-band-on);
		view-transition-name: side-indicator;
		pointer-events: none;
	}
	.mark::after {
		content: '';
		position: absolute;
		inset: auto var(--s-3) 0;
		height: var(--ring-w-2);
		border-radius: var(--r-pill);
		background: var(--brand-band-ink);
	}
	/* The list under Services. Its padding reaches up to the word, so the pointer never crosses a gap. */
	.peek {
		position: absolute;
		top: 100%;
		left: 0;
		z-index: var(--z-menu);
		min-width: 13rem;
		padding: var(--s-2);
		border-radius: var(--r-sm);
		background: var(--sf);
		box-shadow: var(--e-3);
		color: var(--ink);
	}
	.peek p {
		margin: 0;
		padding: var(--s-1) var(--s-3);
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.peek ul {
		margin-bottom: var(--s-1);
		padding-bottom: var(--s-1);
		border-bottom: 1px solid var(--ln);
	}
	.peek a {
		display: flex;
		align-items: center;
		min-height: var(--btn-h);
		padding: 0 var(--s-3);
		border-radius: var(--r-sm);
		color: var(--ink);
		text-decoration: none;
		white-space: nowrap;
	}
	.peek a:hover {
		background: var(--sf2);
	}
	.peek a:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: -3px;
	}
</style>
