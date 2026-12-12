<script lang="ts">
	// One per signed-in shell. Decides what may start by itself (the welcome tour once, then at
	// most one tip a page view), draws the running tour and holds "Tours and help". The rules
	// are in #lib/tours/rules.ts and DESIGN.md "Tours and tips".
	import { untrack } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { preferFor } from '#lib/frame-space.svelte.js';
	import Spotlight from './Spotlight.svelte';
	import TipPointer from './TipPointer.svelte';
	import HelpSheet from './HelpSheet.svelte';
	import { overlays } from '#lib/overlays.svelte.js';
	import { railWorkspace } from '#lib/top-rail.js';
	import { autoWelcome, promptAllowed, tipAllowed, tipsFor } from '#lib/tours/rules.js';
	import { busyScreen, findTarget, offerShowing, onAir } from '#lib/tours/screen.js';
	import { tourStore } from '#lib/tours/store.svelte.js';
	import { frameValue } from '#lib/frame-stream.svelte.js';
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
				const workspace = railWorkspace(roles, here, preferFor(page.data));
				const later = () => {
					if (++tries < 40) timer = setTimeout(consider, 800);
				};
				// The rail streams (frame-stream.svelte.ts): until it is in, wait as for a busy screen.
				const rail = frameValue<{ live?: unknown }>(page.data, 'rail');
				if (!rail && 'rail' in page.data) return later();
				// Never in a child's hub: the tour is the guardian's, and this screen is the child's
				// (flow audit round 2, finding 5).
				if (state.off || state.live || rail?.live || page.data.acting) return;
				// On a phone the welcome tour never starts by itself over the Sunday card (flow audit
				// package 6): "Take the tour" is the first step of Get set up instead.
				const phone = window.innerWidth < 1024;
				const welcome = phone ? null : autoWelcome(here, workspace, roles, state);
				if (welcome) {
					// Wait for a moment card, a toast or a dialog to go.
					if (busyScreen() || onAir() || tourStore.helpOpen) return later();
					if (!promptAllowed(Date.now(), here, tourStore.last)) return later();
					tourStore.prompted(here);
					tourStore.start(welcome.id, { auto: true });
					return;
				}
				// A tip: one a view, only if nothing else asked for attention (a tour offer included).
				if (tourStore.last.path === here || busyScreen() || onAir()) return;
				if (!tipAllowed(Date.now(), here, tourStore.last, offerShowing())) return later();
				const wide = window.innerWidth >= 1024 && matchMedia('(pointer: fine)').matches;
				for (const t of tipsFor(here, roles, state, wide)) {
					const el = findTarget(t.target);
					if (!el) continue;
					const r = el.getBoundingClientRect();
					if (r.top < 0 || r.bottom > window.innerHeight) continue;
					// Marked as shown only once TipPointer has found a clear spot for it.
					tip = t;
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
			onshown={() => {
				if (!tip) return;
				tourStore.prompted(path);
				tourStore.tip(tip.id, 'shown');
			}}
			onclose={(by) => {
				if (by === 'button' && tip) tourStore.tip(tip.id, 'dismissed');
				tip = null;
			}}
		/>
	{/if}
	<HelpSheet />
{/if}
