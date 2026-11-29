<script lang="ts">
	// The Dock's Menu: a full-screen dark overlay (native <dialog>, so Esc closes, focus stays
	// inside and goes back to the Menu button). Giant serif links to the pages the Dock does not
	// hold (hub.ts `morePages`), then "Team sign in" (or "Back to the hub") and "Try a Sunday", then Appearance, Text
	// size and Close. Any link closes it. See docs/DESIGN.md "Public shell".
	import { page } from '$app/state';
	import { afterNavigate } from '$app/navigation';
	import Icon from '#lib/components/Icon.svelte';
	import IconButton from '#lib/components/ui/IconButton.svelte';
	import ThemeChoice from '#lib/components/ThemeChoice.svelte';
	import TextSizeChoice from '#lib/components/TextSizeChoice.svelte';
	import { morePages } from '#lib/content/hub.js';
	import { tryHref } from '#lib/content/involved.js';
	import { isCurrent } from './helpers.js';

	let { open = $bindable(false), back = null }: { open?: boolean; back?: string | null } = $props();

	let dialog = $state<HTMLDialogElement>();
	const path = $derived(page.url.pathname.replace(/\/+$/, '') || '/');

	$effect(() => {
		if (!dialog) return;
		if (open && !dialog.open) dialog.showModal();
		if (!open && dialog.open) dialog.close();
	});
	afterNavigate(() => {
		open = false;
	});

	// A plain click on any link closes the menu (a modified click opens elsewhere, so it stays).
	function onclick(e: MouseEvent) {
		const a = (e.target as Element).closest('a');
		if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
		open = false;
	}
</script>

<dialog bind:this={dialog} class="menu" aria-label="Menu" onclose={() => (open = false)} {onclick}>
	<div class="in">
		<div class="x">
			<IconButton icon="close" label="Close the menu" onclick={() => (open = false)} />
		</div>
		<nav aria-label="More pages" class="places">
			<ul>
				{#each morePages as p, i (p.href)}
					<li style:--i={i}>
						<a
							href={p.href}
							class="big"
							aria-current={isCurrent(path, p.href) ? 'page' : undefined}
						>
							{p.label}
						</a>
					</li>
				{/each}
			</ul>
		</nav>

		<div class="more" style:--i={morePages.length}>
			<a href={back ?? '/sign-in'} class="signin">
				<Icon name={back ? 'arrow-left' : 'user'} size={22} />
				{back ? 'Back to the hub' : 'Team sign in'}
			</a>
			<a href={tryHref} class="try">
				Try a Sunday<Icon name="arrow-right" size={22} stroke={2.2} />
			</a>
		</div>

		<div class="base">
			<div class="choices"><ThemeChoice onDark /><TextSizeChoice onDark /></div>
			<button type="button" class="close" onclick={() => (open = false)}>
				<Icon name="close" size={20} />Close
			</button>
		</div>
	</div>
</dialog>

<style>
	.menu {
		width: 100%;
		height: 100%;
		max-width: none;
		max-height: none;
		margin: 0;
		padding: 0;
		border: 0;
		background: var(--chrome);
		color: #ffffff;
		overflow-y: auto;
	}
	.menu[open] {
		animation: menu-in var(--dur-3) var(--ease-out);
	}
	.menu::backdrop {
		background: var(--chrome);
	}
	.in {
		display: flex;
		flex-direction: column;
		gap: var(--s-8);
		min-height: 100%;
		max-width: var(--public-max);
		margin-inline: auto;
		padding: var(--s-12) var(--public-pad) calc(var(--s-6) + env(safe-area-inset-bottom));
	}
	/* Fixed at the top right, first in the tab order. 44px whatever the pointer. */
	.x {
		position: fixed;
		top: var(--s-3);
		right: var(--public-pad);
		z-index: 2;
		--icon-btn: var(--tap);
	}
	.x :global(.ib) {
		width: var(--tap);
		height: var(--tap);
		border-radius: var(--r-pill);
		background: rgba(255, 255, 255, 0.14);
		color: #ffffff;
	}
	/* Phones: the first giant link starts below the close button. */
	@media (max-width: 719px) {
		.in {
			padding-top: calc(var(--tap) + var(--s-8));
		}
	}
	.x :global(.ib:focus-visible) {
		outline-color: #ffffff;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.big {
		display: block;
		font-family: var(--serif);
		font-weight: 600;
		font-size: clamp(2.5rem, 11vw, 6rem);
		line-height: 0.98;
		letter-spacing: -0.02em;
		color: #ffffff;
		text-decoration: none;
		padding: 0.04em 0;
		transition: transform var(--dur-2) var(--ease-out);
	}
	.big:hover {
		transform: translateX(0.12em);
	}
	.big[aria-current='page'] {
		color: var(--side-mark);
	}
	.big:focus-visible,
	.signin:focus-visible,
	.try:focus-visible,
	.close:focus-visible {
		outline-color: #ffffff;
	}
	.more {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-5);
	}
	.signin {
		display: inline-flex;
		align-items: center;
		gap: var(--s-3);
		min-height: 3.5rem;
		padding: 0 var(--s-8);
		border-radius: var(--r-pill);
		box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--side-ink-strong) 50%, transparent);
		color: var(--side-ink-strong);
		font-size: var(--t-md);
		font-weight: 700;
		text-decoration: none;
	}
	.try {
		display: inline-flex;
		align-items: center;
		gap: var(--s-3);
		min-height: 3.5rem;
		padding: 0 var(--s-8);
		border-radius: var(--r-pill);
		background: #ffffff;
		color: #032868;
		font-size: var(--t-md);
		font-weight: 700;
		text-decoration: none;
	}
	.base {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: var(--s-5);
		margin-top: auto;
		padding-top: var(--s-6);
		border-top: 1px solid var(--side-line);
	}
	.choices {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-4) var(--s-8);
	}
	.close {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
		padding: 0 var(--s-5);
		border: 0;
		border-radius: var(--r-pill);
		background: rgba(255, 255, 255, 0.14);
		color: #ffffff;
		font: inherit;
		font-size: var(--t-sm);
		font-weight: 700;
		cursor: pointer;
	}

	/* The links rise in one after another: 40ms apart, under 400ms in all. */
	.menu[open] li,
	.menu[open] .more,
	.menu[open] .base {
		animation: rise 180ms var(--ease-out) backwards;
		animation-delay: calc(var(--i, 6) * 40ms);
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(24px);
		}
	}
	@keyframes menu-in {
		from {
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.menu[open],
		.menu[open] li,
		.menu[open] .more,
		.menu[open] .base {
			animation: none;
		}
		.big:hover {
			transform: none;
		}
	}
</style>
