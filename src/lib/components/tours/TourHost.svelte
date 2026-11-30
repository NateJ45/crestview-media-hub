<script lang="ts">
	// One per signed-in shell. Decides what may start by itself (the welcome tour once, then at
	// most one tip a page view), draws the running tour and holds "Tours and help". The rules
	// are in #lib/tours/rules.ts and DESIGN.md "Tours and tips".
	import { untrack } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import Spotlight from './Spotlight.svelte';
	import TipPointer from './TipPointer.svelte';
	import HelpSheet from './HelpSheet.svelte';
	import { overlays } from '#lib/overlays.svelte.js';
	import { railWorkspace } from '#lib/top-rail.js';
	import { autoWelcome, promptAllowed, tipsFor } from '#lib/tours/rules.js';
	import { busyScreen, findTarget, onAir } from '#lib/tours/screen.js';
	import { tourStore } from '#lib/tours/store.svelte.js';
	import type { Tip, TourState } from '#lib/tours/types.js';

	const server = $derived(page.data.tours as TourState | undefined);
	const path = $derived(page.url.pathname);

	let tip = $state<Tip | null>(null);
	let ranOn = '';

	// Nothing recorded for this person yet: the overlay queue keeps moments away longer.
	$effect(() => {
		if (server) overlays.firstEver = Object.keys(tourStore.view(server).seen).length === 0;
	});

	// A tour belongs to the page it started on.
	$effect(() => {
		const run = tourStore.running;
		const now = path;
		untrack(() => {
			if (!run) ranOn = '';
			else if (!ranOn) ranOn = now;
			else if (ranOn !== now) tourStore.drop();
		});
	});

	function scrollsSideways(el: HTMLElement) {
		return [el, ...el.querySelectorAll<HTMLElement>('*')].some(
			(n) => n.scrollWidth > n.clientWidth + 8 && getComputedStyle(n).overflowX !== 'visible'
		);
	}

	$effect(() => {
		const here = path;
		return untrack(() => {
			tip = null;
			let timer: ReturnType<typeof setTimeout>;
			let tries = 0;
			const consider = () => {
				const data = page.data.tours as TourState | undefined;
				if (!data || tourStore.running) return;
				const state = tourStore.view(data);
				const roles = page.data.myRoles;
				const workspace = railWorkspace(roles, here);
				const later = () => {
					if (++tries < 40) timer = setTimeout(consider, 800);
				};
				if (state.off || state.live || (page.data as { rail?: { live?: unknown } }).rail?.live)
					return;
				const welcome = autoWelcome(here, workspace, roles, state);
				if (welcome) {
					// Wait for a moment card, a toast or a dialog to go.
					if (busyScreen() || onAir() || tourStore.helpOpen) return later();
					if (!promptAllowed(Date.now(), here, tourStore.last)) return later();
					tourStore.prompted(here);
					tourStore.start(welcome.id, { auto: true });
					return;
				}
				// A tip, only if nothing else asked for attention on this view.
				if (tourStore.last.path === here || busyScreen() || onAir()) return;
				if (!promptAllowed(Date.now(), here, tourStore.last)) return later();
				const wide = window.innerWidth >= 1024 && matchMedia('(pointer: fine)').matches;
				for (const t of tipsFor(here, roles, state, wide)) {
					const el = findTarget(t.target);
					if (!el || (t.overflowing && !scrollsSideways(el))) continue;
					const r = el.getBoundingClientRect();
					if (r.top < 0 || r.bottom > window.innerHeight) continue;
					tip = t;
					tourStore.prompted(here);
					tourStore.tip(t.id, 'shown');
					return;
				}
			};
			timer = setTimeout(consider, 1400);
			return () => clearTimeout(timer);
		});
	});

	async function end(outcome: 'finished' | 'skipped') {
		const welcome = tourStore.running?.tour.kind === 'welcome';
		await tourStore.end(outcome);
		// "Take the tour" ticks on Get set up and the welcome panel.
		if (welcome && outcome === 'finished') await invalidateAll();
	}
</script>

{#if server}
	{#if tourStore.running}
		{#key tourStore.running}
			<Spotlight run={tourStore.running} onend={end} ondrop={() => tourStore.drop()} />
		{/key}
	{:else if tip && !tourStore.helpOpen}
		<TipPointer
			{tip}
			onclose={(by) => {
				if (by === 'button' && tip) tourStore.tip(tip.id, 'dismissed');
				tip = null;
			}}
		/>
	{/if}
	<HelpSheet />
{/if}
