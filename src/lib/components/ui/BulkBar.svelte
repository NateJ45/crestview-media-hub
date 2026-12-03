<script lang="ts">
	// The bar over a list while rows are ticked ("3 people selected", up to two worded actions,
	// "More", and the way out). Hidden at 0. docs/DESIGN.md "Bulk selection".
	//
	// Phone (under 1024px): fixed above the tab bar, full width, a hairline on top; the way out
	// reads "Done". Desktop (1024px+): a pill floating at the bottom centre, "Deselect all", and
	// Esc clears. It raises the shared flag (`setBulk`) so `ActionBar` hides while it shows, and
	// on a phone it sets `--action-clear` on <html> to its own height so page content clears it.
	// An action with `confirm` is still just `onselect`: the page opens its own ConfirmSheet.
	import Button from './Button.svelte';
	import Menu from './Menu.svelte';
	import Icon from '../Icon.svelte';
	import { setBulk } from './bulk.svelte.js';
	import { DUR, prefersReducedMotion } from '#lib/motion.js';
	import { cubicOut } from 'svelte/easing';
	import type { TransitionConfig } from 'svelte/transition';

	type IconName = import('svelte').ComponentProps<typeof Icon>['name'];
	type BulkAction = {
		label: string;
		icon?: IconName;
		onselect: () => void;
		/** The page asks first (its own ConfirmSheet); the bar only calls `onselect`. */
		confirm?: boolean;
		busy?: boolean;
		danger?: boolean;
	};

	let {
		count,
		noun,
		nouns,
		actions,
		onclear,
		total,
		onselectall
	}: {
		count: number;
		/** Singular: "person". */
		noun: string;
		/** The plural when adding "s" is wrong: "people". */
		nouns?: string;
		actions: BulkAction[];
		onclear: () => void;
		/** All there are, for "Select all 24" (shown while `count` is less). */
		total?: number;
		onselectall?: () => void;
	} = $props();

	let el = $state<HTMLElement>();
	let wide = $state(false);
	const word = $derived(count === 1 ? noun : (nouns ?? `${noun}s`));
	const shown = $derived(actions.slice(0, 2));
	const more = $derived(actions.slice(2));

	$effect(() => {
		const mq = matchMedia('(min-width: 1024px)');
		const sync = () => (wide = mq.matches);
		sync();
		mq.addEventListener('change', sync);
		return () => mq.removeEventListener('change', sync);
	});
	$effect(() => {
		setBulk(count);
		return () => setBulk(0);
	});
	$effect(() => {
		const root = document.documentElement;
		if (!el || wide) return;
		const node = el;
		const set = () => root.style.setProperty('--action-clear', `${node.offsetHeight}px`);
		set();
		const ro = new ResizeObserver(set);
		ro.observe(node);
		return () => {
			ro.disconnect();
			root.style.removeProperty('--action-clear');
		};
	});

	function onkey(e: KeyboardEvent) {
		if (e.key === 'Escape' && wide && count > 0 && !e.defaultPrevented) onclear();
	}

	// A short rise; under reduced motion only a fade.
	function barIn(_n: Element): TransitionConfig {
		if (prefersReducedMotion()) return { duration: DUR.press, css: (t) => `opacity: ${t}` };
		return {
			duration: DUR.move,
			easing: cubicOut,
			css: (t) => `opacity: ${t}; translate: 0 ${(1 - t) * 12}px`
		};
	}
</script>

<svelte:window onkeydown={onkey} />

{#if count > 0}
	<div class="bb" bind:this={el} role="region" aria-label="Selected" in:barIn out:barIn>
		<div class="info">
			<p class="count" aria-live="polite">{count} {word} selected</p>
			{#if onselectall && total !== undefined && count < total}
				<button type="button" class="link" onclick={onselectall}>Select all {total}</button>
			{/if}
		</div>
		<div class="acts">
			{#each shown as a (a.label)}
				<Button
					variant={a.danger ? 'danger' : 'secondary'}
					icon={a.icon}
					busy={a.busy}
					onclick={a.onselect}
				>
					{a.label}
				</Button>
			{/each}
			{#if more.length}
				<Menu
					label="More"
					align="start"
					items={more.map((a) => ({ label: a.label, danger: a.danger, onselect: a.onselect }))}
				/>
			{/if}
		</div>
		<button type="button" class="link leave" onclick={onclear}>
			{wide ? 'Deselect all' : 'Done'}
		</button>
	</div>
{/if}

<style>
	/* Phone: full width above the tab bar. */
	.bb {
		position: fixed;
		left: 0;
		right: 0;
		bottom: calc(var(--tabbar-h) + env(safe-area-inset-bottom));
		z-index: var(--z-dock);
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		grid-template-areas:
			'info leave'
			'acts acts';
		align-items: center;
		gap: var(--s-1) var(--s-3);
		padding: var(--s-2) var(--s-4) var(--s-3);
		background: var(--sf);
		border-top: 1px solid var(--ln);
		color: var(--ink);
	}
	.info {
		grid-area: info;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		column-gap: var(--s-3);
		min-width: 0;
	}
	.count {
		margin: 0;
		font-size: var(--t-base);
		font-weight: var(--w-bold);
	}
	.acts {
		grid-area: acts;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		min-width: 0;
	}
	.leave {
		grid-area: leave;
	}
	.link {
		display: inline-flex;
		align-items: center;
		min-height: var(--btn-h);
		padding: 0 var(--s-2);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--acc);
		font: inherit;
		font-size: var(--t-base);
		font-weight: var(--w-bold);
		cursor: pointer;
	}
	.link:hover {
		text-decoration: underline;
	}
	.link:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	/* Desktop: a pill floating at the bottom centre. */
	@media (min-width: 1024px) {
		.bb {
			left: 0;
			right: 0;
			bottom: var(--s-6);
			display: flex;
			flex-wrap: wrap;
			justify-content: center;
			align-items: center;
			gap: var(--s-2) var(--s-4);
			width: fit-content;
			max-width: calc(100% - var(--s-8));
			margin-inline: auto;
			padding: var(--s-2) var(--s-3) var(--s-2) var(--s-5);
			border: 0;
			border-radius: var(--r-pill);
			box-shadow: var(--e-3);
		}
	}
</style>
