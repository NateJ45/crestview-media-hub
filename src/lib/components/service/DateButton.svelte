<script lang="ts">
	// The service page's date button: a month with a dot on every service date, each a link to that
	// day's page (the view you are on is kept). A popover under the button; on touch or a narrow
	// window the shared Sheet. The dot is never alone: a service date is a link and says so, and any
	// other day is plain text.
	import { onMount } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { Sheet } from '#lib/components/ui/index.js';
	import MonthDots from './MonthDots.svelte';

	let {
		date,
		today,
		days,
		hrefFor,
		label = 'Change date'
	}: {
		/** The date the page is on; '' on the list. */
		date: string;
		today: string;
		/** Service dates, oldest first. */
		days: string[];
		hrefFor: (date: string) => string;
		label?: string;
	} = $props();

	const uid = $props.id();
	/** A fresh month every time it opens. */
	let turn = $state(0);

	let asSheet = $state(false);
	let sheet = $state(false);
	let open = $state(false);
	let btn = $state<HTMLButtonElement>();
	let pop = $state<HTMLElement>();
	let at = $state({ top: 0, left: 0 });
	onMount(() => {
		const mq = matchMedia('(pointer: coarse), (max-width: 639px)');
		const set = () => (asSheet = mq.matches);
		set();
		mq.addEventListener('change', set);
		return () => mq.removeEventListener('change', set);
	});

	function toggle() {
		turn++;
		if (asSheet) return void (sheet = true);
		if (!pop || !btn) return;
		if (open) return pop.hidePopover();
		pop.showPopover();
		const r = btn.getBoundingClientRect();
		at = {
			top: r.bottom + 6,
			left: Math.max(8, Math.min(r.left, innerWidth - pop.offsetWidth - 8))
		};
		pop.querySelector<HTMLElement>('[aria-current="page"]')?.focus();
	}
	function shut() {
		pop?.hidePopover();
		sheet = false;
	}
</script>

<svelte:window onresize={() => open && pop?.hidePopover()} />

{#snippet calendar()}
	{#key turn}<MonthDots {today} {days} {date} {hrefFor} onselect={shut} />{/key}
{/snippet}

<button
	bind:this={btn}
	type="button"
	class="open"
	aria-haspopup="dialog"
	aria-expanded={open || sheet}
	aria-controls="cal-{uid}"
	onclick={toggle}
>
	<Icon name="calendar" size={18} />
	<span>{label}</span>
</button>

{#if asSheet}
	<Sheet bind:open={sheet} title={label}>{@render calendar()}</Sheet>
{:else}
	<div
		bind:this={pop}
		id="cal-{uid}"
		class="pop"
		popover="auto"
		role="dialog"
		aria-label={label}
		style:top="{at.top}px"
		style:left="{at.left}px"
		ontoggle={(e) => (open = e.newState === 'open')}
	>
		{@render calendar()}
	</div>
{/if}

<style>
	.open {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--btn-h);
		padding-inline: var(--s-3);
		border: 0;
		border-radius: var(--r-sm);
		background: none;
		box-shadow: var(--ring-firm);
		color: var(--ink);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		white-space: nowrap;
		cursor: pointer;
	}
	@media (pointer: coarse) {
		.open {
			min-height: var(--btn-h-lg);
		}
	}
	.open:hover {
		background: var(--sf2);
	}
	.open:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: var(--ring-w-2);
	}
	.pop {
		position: fixed;
		inset: auto;
		margin: 0;
		width: 19rem;
		padding: var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-md);
		background: var(--sf);
		color: var(--ink);
		box-shadow: var(--e-3);
	}
</style>
