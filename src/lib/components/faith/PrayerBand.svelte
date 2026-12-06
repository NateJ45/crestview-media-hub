<script lang="ts">
	// "Pray now" (DESIGN.md "Faith across the hub"): the office the church clock is in, as a square
	// crop of its scene art on the office's identity colour, its name, its hours and the season
	// chip; one tap opens that office. The same band on home (module and classic page), in the
	// #devotions room header and on the leaders' Today, so faith looks the same everywhere it
	// shows. `reading` adds today's reading as one quiet line. Nothing here counts, nags or writes:
	// no streak, no "not yet", no badge. The sun rises once inside the tile (OfficeScene), and not at
	// all under reduced motion.
	import Icon from '#lib/components/Icon.svelte';
	import OfficeScene from './OfficeScene.svelte';
	import SeasonChip from './SeasonChip.svelte';
	import type { OfficeNow, PrayNowView } from '#lib/faith/pray-now.js';

	let {
		view,
		slim = false,
		go = 'Pray now',
		tour
	}: {
		view: OfficeNow & { reading?: PrayNowView['reading'] };
		/** One row (a room header, a dashboard side card): a smaller tile, no hours line. */
		slim?: boolean;
		/** The link's words ("Pray now", "Open"). */
		go?: string;
		tour?: string;
	} = $props();
</script>

<section
	class="pray"
	class:slim
	data-scene={view.scene}
	data-season={view.look}
	aria-label="Pray now, {view.name}"
	data-tour={tour}
>
	<a class="main" href={view.href}>
		<span class="tile"><OfficeScene scene={view.scene} tile /></span>
		<span class="words">
			<span class="chip"><SeasonChip season={view.season} onOffice /></span>
			<span class="name">{view.name}</span>
			{#if !slim}<span class="hours">{view.hours}</span>{/if}
		</span>
		<span class="go">
			<span class="go-words">{go}</span>
			<Icon name="arrow-right" size={18} />
		</span>
	</a>
	{#if view.reading}
		<p class="reading">
			<a href={view.reading.href}>{view.reading.words}</a>
		</p>
	{/if}
</section>

<style>
	.pray {
		display: grid;
		min-width: 0;
		overflow: hidden;
		border-radius: var(--r-lg);
		background: var(--office-bg, var(--sf2));
		color: var(--office-ink);
	}
	.main {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--s-4);
		padding: var(--s-3);
		color: inherit;
		text-decoration: none;
		border-radius: var(--r-lg);
		transition: background var(--dur-1) var(--ease-out);
	}
	.main:hover {
		background: color-mix(in srgb, var(--office-ink) 8%, transparent);
	}
	.main:active {
		background: color-mix(in srgb, var(--office-ink) 14%, transparent);
	}
	.main:focus-visible {
		outline-color: var(--office-ink);
		outline-offset: calc(var(--s-1) * -1);
	}
	.tile {
		display: block;
		width: calc(var(--s-16) + var(--s-6));
		aspect-ratio: 1;
		overflow: hidden;
		border-radius: var(--r-sm);
		outline: 1px solid color-mix(in srgb, var(--office-ink) 18%, transparent);
		outline-offset: -1px;
	}
	.words {
		display: grid;
		gap: var(--s-1);
		justify-items: start;
		min-width: 0;
	}
	.chip {
		margin-bottom: var(--s-1);
	}
	.name {
		font-size: var(--t-lg);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-tight);
		line-height: var(--lh-tight);
		overflow-wrap: anywhere;
	}
	.hours {
		color: var(--office-ink2);
		font-size: var(--t-sm);
	}
	.go {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--btn-h);
		padding-inline: var(--s-3);
		border: 1px solid var(--office-ink2);
		border-radius: var(--r-pill);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		white-space: nowrap;
	}
	.reading {
		margin: 0;
		padding: var(--s-3) var(--s-4);
		border-top: 1px solid color-mix(in srgb, var(--office-ink) 18%, transparent);
		font-size: var(--t-sm);
		min-width: 0;
	}
	.reading a {
		display: inline-flex;
		align-items: center;
		min-height: var(--btn-h);
		color: var(--office-ink2);
		overflow-wrap: anywhere;
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.reading a:hover {
		color: var(--office-ink);
	}
	.reading a:focus-visible {
		outline-color: var(--office-ink);
	}
	.slim .main {
		gap: var(--s-3);
		padding: var(--s-2);
	}
	.slim .tile {
		width: var(--s-12);
	}
	.slim .name {
		font-size: var(--t-base);
	}
	.slim .chip {
		margin-bottom: 0;
	}
	/* Phones: a smaller tile, and the link keeps only its arrow so the name never wraps early. */
	@media (max-width: 479.98px) {
		.tile {
			width: var(--s-16);
		}
		.go-words {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
		.go {
			padding-inline: var(--s-2);
		}
	}
	@media (pointer: coarse) {
		.go,
		.reading a {
			min-height: var(--tap);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.main {
			transition: none;
		}
	}
</style>
