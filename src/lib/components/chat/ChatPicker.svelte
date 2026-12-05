<script module lang="ts">
	export type PickerTab = 'emoji' | 'gifs' | 'shelf';
</script>

<script lang="ts">
	// The message bar's picker (build A1, DESIGN.md "Message bar and picker"): one popover above the
	// bar from 1024px, the one bottom sheet below. Segmented tabs Emoji, GIFs and Shelf, each with
	// its own search box. Emoji go into the field and the picker stays open; a GIF posts at once and
	// closes it. Esc closes and focus goes back to the button that opened it.
	import { onMount, tick } from 'svelte';
	import Sheet from '../ui/Sheet.svelte';
	import EmojiPicker from './EmojiPicker.svelte';
	import GifTab from './GifTab.svelte';
	import ShelfTab from './ShelfTab.svelte';

	let {
		open = $bindable(false),
		tab = $bindable<PickerTab>('emoji'),
		anchor = null,
		onemoji,
		ongif
	}: {
		open?: boolean;
		tab?: PickerTab;
		/** The message bar it sits above (wide screens). */
		anchor?: HTMLElement | null;
		onemoji: (value: string) => void;
		ongif: (token: string) => void;
	} = $props();

	const uid = $props.id();
	const TABS: { key: PickerTab; label: string }[] = [
		{ key: 'emoji', label: 'Emoji' },
		{ key: 'gifs', label: 'GIFs' },
		{ key: 'shelf', label: 'Shelf' }
	];

	let wide = $state(false);
	let pop = $state<HTMLElement>();
	let pos = $state<{ right: number; bottom: number; width: number }>({
		right: 8,
		bottom: 80,
		width: 0
	});
	let opener: Element | null = null;

	onMount(() => {
		const mql = matchMedia('(min-width: 1024px)');
		wide = mql.matches;
		const on = () => (wide = mql.matches);
		mql.addEventListener('change', on);
		return () => mql.removeEventListener('change', on);
	});

	function place() {
		if (!anchor) return;
		const r = anchor.getBoundingClientRect();
		pos = {
			right: Math.max(8, window.innerWidth - r.right),
			bottom: window.innerHeight - r.top + 8,
			width: r.width
		};
	}

	$effect(() => {
		if (open) opener = document.activeElement;
	});
	$effect(() => {
		if (!open || !wide || !pop) return;
		place();
		if (!pop.matches(':popover-open')) pop.showPopover();
		void tick().then(() =>
			pop?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus()
		);
	});

	function closed() {
		if (!open) return;
		open = false;
		if (opener instanceof HTMLElement) opener.focus();
	}

	function keyTabs(e: KeyboardEvent) {
		const i = TABS.findIndex((t) => t.key === tab);
		let j = -1;
		if (e.key === 'ArrowRight') j = (i + 1) % TABS.length;
		else if (e.key === 'ArrowLeft') j = (i - 1 + TABS.length) % TABS.length;
		else if (e.key === 'Home') j = 0;
		else if (e.key === 'End') j = TABS.length - 1;
		if (j < 0) return;
		e.preventDefault();
		tab = TABS[j].key;
		void tick().then(() => document.getElementById(`${uid}-t-${tab}`)?.focus());
	}

	function gif(token: string) {
		ongif(token);
		open = false;
		if (opener instanceof HTMLElement) opener.focus();
	}
</script>

{#snippet body()}
	<div class="picker">
		<div class="tabs" role="tablist" aria-label="Pick from" tabindex="-1" onkeydown={keyTabs}>
			{#each TABS as t (t.key)}
				<button
					type="button"
					role="tab"
					id="{uid}-t-{t.key}"
					aria-selected={tab === t.key}
					aria-controls="{uid}-p"
					tabindex={tab === t.key ? 0 : -1}
					onclick={() => (tab = t.key)}
				>
					{t.label}
				</button>
			{/each}
		</div>
		<div class="panel" role="tabpanel" id="{uid}-p" aria-labelledby="{uid}-t-{tab}">
			{#if tab === 'emoji'}
				<EmojiPicker inline open onpick={onemoji} />
			{:else if tab === 'gifs'}
				<GifTab onpick={gif} />
			{:else}
				<ShelfTab onpick={gif} {onemoji} />
			{/if}
		</div>
	</div>
{/snippet}

{#if open}
	{#if wide}
		<div
			bind:this={pop}
			class="pop"
			popover="auto"
			style:right="{pos.right}px"
			style:bottom="{pos.bottom}px"
			ontoggle={(e) => e.newState === 'closed' && closed()}
		>
			{@render body()}
		</div>
	{:else}
		<Sheet bind:open title="Emoji and GIFs" size="tall" closeLabel="Close">
			{@render body()}
		</Sheet>
	{/if}
{/if}

<style>
	.pop {
		position: fixed;
		inset: auto;
		margin: 0;
		padding: var(--s-3);
		width: min(calc(var(--s-16) * 7), calc(100vw - var(--s-4)));
		height: min(calc(var(--s-16) * 7), calc(100dvh - var(--s-16) * 2));
		overflow: hidden;
		border: 0;
		border-radius: var(--r-lg);
		background: var(--sf);
		color: var(--ink);
		box-shadow: var(--ring), var(--e-3);
		z-index: var(--z-popover);
	}
	.picker {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		height: 100%;
		min-height: 0;
	}
	/* Sheets on phones: the picker fills the tall sheet's body. */
	:global(dialog) .picker {
		height: min(70dvh, calc(var(--s-16) * 9));
	}
	/* Segmented tabs: a soft track, the chosen tab a raised pill. */
	.tabs {
		flex: none;
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: var(--s-1);
		padding: var(--s-1);
		border-radius: var(--r-lg);
		background: var(--sf2);
	}
	[role='tab'] {
		min-height: var(--icon-btn);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink2);
		font: inherit;
		font-size: var(--t-base);
		font-weight: var(--w-semi);
		cursor: pointer;
		transition:
			background var(--dur-1) var(--ease-out),
			color var(--dur-1) var(--ease-out);
	}
	[role='tab']:hover {
		color: var(--ink);
	}
	[role='tab'][aria-selected='true'] {
		background: var(--card);
		color: var(--ink);
		box-shadow: var(--ring), var(--e-1);
	}
	[role='tab']:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 1px; /* raw-ok: the ring sits just outside the tab */
	}
	.panel {
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
	}
	.panel > :global(*) {
		flex: 1;
		min-height: 0;
	}
	@media (pointer: coarse) {
		[role='tab'] {
			min-height: var(--tap);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		[role='tab'] {
			transition: none;
		}
	}
</style>
