<script lang="ts">
	// The page answers a press (docs/DESIGN.md "Page shell while a page loads"): when a visit's
	// data is not back within SHELL_DELAY (100ms), `#main` shows the pressed page's own title and
	// a calm skeleton of its template (`src/lib/nav-shell.ts`), until the real page lands. A quick
	// visit never shows it. The page on screen stays mounted underneath, hidden, so a visit that
	// fails or is cancelled returns to it as it was. Used once, in AppShell, around every page of
	// the signed-in frames (the team, worship and leaders' layouts).
	import type { Snippet } from 'svelte';
	import { navigating, page } from '$app/state';
	import { SHELL_DELAY, shellFor } from '#lib/nav-shell.js';
	import Skeleton from './Skeleton.svelte';
	import IconTile from './IconTile.svelte';
	import { semKeyNear } from '#lib/semantics.js';

	let { children }: { children: Snippet } = $props();

	const target = $derived(shellFor(page.url, navigating));
	const key = $derived(target?.path ?? null);
	let late = $state(false);
	$effect(() => {
		if (!key) {
			late = false;
			return;
		}
		const t = setTimeout(() => {
			late = true;
			// The shell is a new page: start it at the top (SvelteKit does the same on arrival, and
			// has already kept this page's place for Back). Back and Forward restore their own.
			if (navigating.type !== 'popstate' && window.scrollY > 0) window.scrollTo({ top: 0 });
		}, SHELL_DELAY);
		return () => clearTimeout(t);
	});
	const shown = $derived(late && target ? target : null);
	// The tile PageHeader will draw beside the title (its own rule): the page's icon, except on
	// the Academy and This Sunday, which draw their own headers.
	const tile = $derived(
		shown && !/^\/my\/(learn|schedule\/\d)/.test(shown.path) ? semKeyNear(shown.path) : null
	);
	const label = $derived(shown?.title ? `Loading ${shown.title}` : 'Loading the page');
</script>

{#if shown}
	<div
		class="page-wrap page-col ps"
		class:narrow={shown.template === 'reading'}
		data-page-shell={shown.template}
	>
		<div class="head" aria-hidden="true">
			{#if tile}<span class="tile"><IconTile sem={tile} size="md" /></span>{/if}
			{#if shown.title}
				<p class="title">{shown.title}</p>
			{:else}
				<span class="bar"></span>
			{/if}
		</div>
		{#if shown.template === 'dash'}
			<Skeleton variant="dash" delay={0} {label} />
		{:else if shown.template === 'detail'}
			<Skeleton variant="profile" delay={0} {label} />
		{:else if shown.template === 'list'}
			<div class="card"><Skeleton variant="rows" lines={7} delay={0} {label} /></div>
		{:else if shown.template === 'reading'}
			<Skeleton variant="lines" lines={9} delay={0} {label} />
		{:else}
			<Skeleton variant="lines" lines={4} delay={0} {label} />
		{/if}
	</div>
{/if}
<div class="held" class:gone={!!shown}>
	{@render children()}
</div>

<style>
	.held {
		display: contents;
	}
	.held.gone {
		display: none;
	}
	/* The header sits where PageHeader's does (its compact title), so the swap does not move it. */
	.head {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: calc(var(--t-xl) * var(--lh-head));
		padding-bottom: var(--s-2);
		min-width: 0;
	}
	.title {
		min-width: 0;
		font-family: var(--sans);
		font-weight: var(--w-bold);
		font-size: var(--t-xl);
		line-height: var(--lh-head);
		letter-spacing: var(--track-tight);
		color: var(--ink);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.tile {
		display: flex;
		flex: none;
	}
	/* As in PageHeader: no room for the tile on a small phone. */
	@media (max-width: 479.98px) {
		.tile {
			display: none;
		}
	}
	.bar {
		display: block;
		width: 40%;
		height: 1.25em;
		border-radius: var(--r-sm);
		background: var(--sf2);
		box-shadow: var(--ring);
	}
	.card {
		padding: var(--s-2) var(--s-4);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--e-1);
	}
	/* Fades in over the page's own swap time; nothing moves, and reduced motion just shows it. */
	@media (prefers-reduced-motion: no-preference) {
		.ps {
			transition: opacity var(--dur-swap) var(--ease-out);
		}
		@starting-style {
			.ps {
				opacity: 0;
			}
		}
	}
</style>
