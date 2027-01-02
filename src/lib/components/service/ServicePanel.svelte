<script lang="ts">
	// The service page's side panel (DESIGN.md "Service page"). From 1280px it slides in at the right
	// and pushes the page narrower, so the page stays in use beside it; below that it is the shared
	// Sheet, as tall as it needs to be on a phone. Escape or Close shuts it and focus
	// goes back to what opened it. One at a time, shared with the frame (`service-panel.svelte.ts`).
	// `over`: a page with no room beside it (My Schedule) has the Sheet at every width.
	import { onMount, setContext, tick } from 'svelte';
	import { onNavigate } from '$app/navigation';
	import { IconButton, Sheet } from '#lib/components/ui/index.js';
	import { framePanels } from '#lib/frame-panels.svelte.js';
	import { tourStore } from '#lib/tours/store.svelte.js';
	import { IN_PANEL, servicePanel as panel } from './service-panel.svelte.js';

	let { over = false }: { over?: boolean } = $props();
	setContext(IN_PANEL, true);
	let wide = $state(false);
	onMount(() => {
		const mq = matchMedia('(min-width: 1280px)');
		const sync = () => (wide = mq.matches && !over);
		sync();
		mq.addEventListener('change', sync);
		return () => {
			mq.removeEventListener('change', sync);
			panel.close();
			panel.content = null;
		};
	});

	// Emptied just before another page takes this one's place: a panel's title and words are live
	// getters over the page's data, and by then that data is already the next page's.
	onNavigate(({ from, to }) => {
		if (from?.route.id === to?.route.id) return;
		panel.close();
		panel.content = null;
	});

	// The help panel is the tours' own: it and this one are never open together either.
	$effect(() => {
		if (tourStore.helpOpen) panel.close();
	});

	let aside = $state<HTMLElement>();
	let was: 'beside' | 'sheet' | '' = '';
	$effect(() => {
		const now = panel.open ? (wide ? 'beside' : 'sheet') : '';
		void panel.turn;
		if (now === 'beside')
			tick().then(() => {
				aside?.focus({ preventScroll: true });
				makeRoom();
			});
		// Closed by its own button or Escape: back to the opener, unless another panel took over. The
		// Sheet gives focus back by itself, except where the save inside it took the opener away.
		else if (!now && was && framePanels.open === null) {
			const from = was;
			tick().then(() => (from === 'beside' ? panel.giveBack() : panel.settle()));
		}
		was = now;
	});

	const subtitle = $derived.by(() => {
		const s = panel.content?.subtitle;
		return typeof s === 'function' ? s() : s;
	});

	/** In a short window a tall page heading leaves the panel a few lines: the page glides up under it. */
	function makeRoom() {
		if (!aside) return;
		const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
		if (innerHeight - aside.getBoundingClientRect().top >= 28 * rem) return;
		const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
		aside.scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' });
	}

	// Until the page scrolls, its own heading is above the panel. The room left under that is
	// measured, so the panel always ends inside the window with its foot in sight.
	$effect(() => {
		const el = aside;
		if (!el) return;
		let frame = 0;
		const fit = () => {
			frame = 0;
			el.style.setProperty('--room', `${innerHeight - el.getBoundingClientRect().top}px`);
		};
		const soon = () => (frame ||= requestAnimationFrame(fit));
		fit();
		addEventListener('scroll', soon, { passive: true, capture: true });
		addEventListener('resize', soon);
		return () => {
			cancelAnimationFrame(frame);
			removeEventListener('scroll', soon, { capture: true });
			removeEventListener('resize', soon);
		};
	});
</script>

{#if wide}
	{#if panel.open && panel.content}
		{@const c = panel.content}
		<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
		<aside
			bind:this={aside}
			class="side"
			tabindex="-1"
			data-own-keys
			aria-labelledby="sp-h"
			onkeydown={(e) => {
				if (e.key !== 'Escape' || e.defaultPrevented) return;
				panel.close();
			}}
		>
			<header>
				<div class="titles">
					<h2 id="sp-h">{c.title}</h2>
					{#if subtitle}<p>{subtitle}</p>{/if}
				</div>
				<IconButton icon="close" label="Close" onclick={() => panel.close()} />
			</header>
			{#key panel.turn}
				<div class="body">{@render c.body()}</div>
			{/key}
			{#if panel.foot}
				<footer>
					{#if panel.foot.note}<p>{panel.foot.note}</p>{/if}
					{@render panel.foot.row()}
				</footer>
			{/if}
		</aside>
	{/if}
{:else}
	<Sheet
		bind:open={() => panel.open, (v) => (v ? null : panel.close())}
		title={panel.content?.title ?? ''}
		{subtitle}
		side="right"
		veil="light"
		footer={panel.foot?.row}
		note={panel.foot?.note}
	>
		{#key panel.turn}{@render panel.content?.body()}{/key}
	</Sheet>
{/if}

<style>
	.side {
		position: sticky;
		top: calc(var(--rail-h) + var(--gutter));
		display: flex;
		flex-direction: column;
		max-height: calc(var(--room, 100dvh - var(--rail-h) - var(--gutter)) - var(--gutter));
		min-width: 0;
		border: 1px solid var(--ln);
		border-radius: var(--r-lg);
		background: var(--sf);
		animation: side-in var(--dur-move) var(--ease-out);
	}
	.side:focus {
		outline: none;
	}
	.side:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: var(--ring-w-1);
	}
	header {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--s-3);
		padding: var(--s-3) var(--s-4);
		border-bottom: 1px solid var(--ln);
	}
	.titles {
		min-width: 0;
	}
	h2,
	p {
		margin: 0;
	}
	h2 {
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
		overflow-wrap: anywhere;
	}
	p {
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.body {
		flex: 1 1 auto;
		min-height: 0;
		overflow-y: auto;
		padding: var(--s-3) var(--s-4) var(--s-4);
	}
	/* Pinned under the part that scrolls: the save is in sight however long the form is. */
	footer {
		flex: none;
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		padding: var(--s-3) var(--s-4);
		border-top: 1px solid var(--ln);
	}
	footer p {
		flex: 1 0 100%;
		line-height: var(--lh-snug);
	}
	@keyframes side-in {
		from {
			opacity: 0;
			transform: translateX(var(--s-4));
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.side {
			animation: none;
		}
	}
</style>
