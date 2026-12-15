<script lang="ts">
	// What a page carries for tours: the "?" that starts this page's tour, on the title row right
	// after the title. Nothing is offered unasked, so `part="strip"` (still passed by the shared
	// page headers) draws nothing. docs/DESIGN.md "Tours and tips".
	import { onMount, untrack } from 'svelte';
	import { page } from '$app/state';
	import IconButton from '../ui/IconButton.svelte';
	import { toursFor } from '#lib/tours/rules.js';
	import { findTarget } from '#lib/tours/screen.js';
	import { tourStore } from '#lib/tours/store.svelte.js';
	import { frameValue } from '#lib/frame-stream.svelte.js';
	import type { TourState } from '#lib/tours/types.js';

	let { part = 'help' }: { part?: 'help' | 'strip' } = $props();

	const server = $derived(page.data.tours as TourState | undefined);
	const roles = $derived(page.data.myRoles);
	const path = $derived(page.url.pathname);
	const view = $derived(server ? tourStore.view(server) : null);
	// Nothing tour-related is drawn while a live run is on screen, the "?" included.
	const runOn = $derived(!!frameValue<{ live?: unknown }>(page.data, 'rail')?.live || !!view?.live);

	const here = () =>
		toursFor(path, roles).filter((t) => t.steps.some((s) => s.target && findTarget(s.target)));

	let hasTour = $state(false);
	const look = () => (hasTour = here().length > 0);

	onMount(() => {
		// Once the page is drawn: the caller's tour needs its button on screen.
		const t = setTimeout(look, 80);
		return () => clearTimeout(t);
	});

	let seenPath = untrack(() => page.url.pathname);
	$effect(() => {
		const now = path;
		untrack(() => {
			if (now === seenPath) return;
			seenPath = now;
			setTimeout(look, 80);
		});
	});

	// The "?" replays this page's own tour (the caller's one has its own card).
	function help() {
		const tours = here();
		const t = tours.find((x) => !x.needs) ?? tours[0];
		if (t) tourStore.start(t.id);
	}
</script>

{#if part === 'help' && view && !view.off && !runOn && hasTour}
	<span class="ask">
		<IconButton icon="help" label="Tour of this page" onclick={help} />
	</span>
{/if}

<style>
	/* The "?" sits on the title's line without making it any taller. */
	.ask {
		display: inline-flex;
		flex: none;
		align-self: center;
		margin-block: calc(-1 * var(--s-3));
	}
</style>
