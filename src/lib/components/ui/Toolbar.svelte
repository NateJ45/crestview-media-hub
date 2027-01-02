<script lang="ts">
	// The one row under the tabs: the view switch or primary action on the left (`start`), a
	// search Field in the middle (`search`), the period or other always-on picks on the right
	// (`trail`), and the filters (`end`). Under 640px the `end` filters leave the row and sit
	// behind one worded "Filter (n)" button that opens a `Sheet`; `trail` stays in view.
	// `active` is how many filters are in force (the number in the button). Under 640px the
	// `start` switches keep one line and scroll sideways (faded edge) rather than wrap. Inside
	// a DataTable's `toolbar` it sits in the table's card. docs/DESIGN.md "Lists and tables".
	import { onMount, type Snippet } from 'svelte';
	import Icon from '../Icon.svelte';
	import Sheet from './Sheet.svelte';
	import { edgeFade } from '#lib/edge-fade.js';

	let {
		start,
		search,
		end,
		trail,
		active = 0,
		sheetTitle = 'Filters',
		label,
		tour,
		fold = false
	}: {
		/** `end` holds the same controls as `start` and `trail` (PhoneToolbar): a phone has only the
		 *  button, a wider page only the row. Decided by CSS, so the first paint is already right. */
		fold?: boolean;
		/** A `data-tour` key (#lib/tours). */
		tour?: string;
		start?: Snippet;
		search?: Snippet;
		/** Filters: inline from 640px, in a Sheet behind "Filter" below. */
		end?: Snippet;
		/** Always visible, right-aligned: the period, a count, a small switch. */
		trail?: Snippet;
		/** How many filters are in force, shown as "Filter (2)". */
		active?: number;
		sheetTitle?: string;
		/** Spoken name of the group of controls, e.g. "Filter people". */
		label?: string;
	} = $props();

	let narrow = $state(false);
	let open = $state(false);
	onMount(() => {
		const mq = matchMedia('(max-width: 639px)');
		const sync = () => {
			narrow = mq.matches;
			if (!narrow) open = false;
		};
		sync();
		mq.addEventListener('change', sync);
		return () => mq.removeEventListener('change', sync);
	});
</script>

<div class="tb" class:fold role="group" aria-label={label} data-tour={tour}>
	{#if start}<div class="start" use:edgeFade>{@render start()}</div>{/if}
	{#if search}<div class="mid">{@render search()}</div>{/if}
	{#if end || trail}
		<div class="right" class:only={fold && !trail}>
			{#if end}
				<button
					type="button"
					class="fbtn"
					aria-haspopup="dialog"
					aria-label={`Filter${active ? `, ${active} in force` : ''}`}
					onclick={() => (open = true)}
				>
					<Icon name="list" size={18} stroke={2.2} />
					<span>Filter{active ? ` (${active})` : ''}</span>
				</button>
				{#if !narrow && !fold}<div class="end">{@render end()}</div>{/if}
			{/if}
			{#if trail}<div class="trail">{@render trail()}</div>{/if}
		</div>
	{/if}
</div>

{#if end && narrow}
	<Sheet bind:open title={sheetTitle}>
		<div class="sheetbody">{@render end()}</div>
	</Sheet>
{/if}

<style>
	.tb {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--s-3) var(--s-4);
		min-width: 0;
	}
	.start,
	.end,
	.trail,
	.right {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-3);
		min-width: 0;
	}
	.mid {
		flex: 1 1 16rem;
		min-width: 0;
	}
	.right {
		margin-left: auto;
		/* Wrapped, the buttons line up on the right edge at every width, not left at 320 and right at 390. */
		justify-content: flex-end;
	}
	/* Alone in the row (a phone row holding only "Filter"), it starts at the left like a lead. */
	.right:first-child {
		margin-left: 0;
	}
	.fbtn {
		display: none;
		align-items: center;
		gap: var(--s-1h);
		min-height: var(--btn-h);
		padding: 0 var(--s-4);
		border: 0;
		border-radius: var(--r-btn);
		background: var(--sf);
		color: var(--acc);
		box-shadow: var(--ring-2);
		font: inherit;
		font-size: var(--t-base);
		font-weight: var(--w-bold);
		cursor: pointer;
	}
	/* It holds the phone's button and nothing else. */
	@media (min-width: 640px) {
		.right.only {
			display: none;
		}
	}
	.sheetbody {
		display: flex;
		flex-direction: column;
		align-items: stretch;
		gap: var(--s-4);
		padding-bottom: var(--s-4);
	}
	@media (max-width: 639.98px) {
		.tb {
			align-items: center;
		}
		/* One line of switches that scrolls sideways when it does not fit, never two. */
		.start {
			flex: 1 1 100%;
			flex-wrap: nowrap;
			overflow-x: auto;
			overscroll-behavior-x: contain;
			scrollbar-width: none;
			/* Room for focus rings inside the scroll box. */
			margin: calc(var(--s-1) * -1);
			padding: var(--s-1);
		}
		.start::-webkit-scrollbar {
			display: none;
		}
		.start > :global(*) {
			flex: 1 0 auto;
		}
		/* A "Show" menu is as wide as its words; only a strip of choices fills the row. */
		.start > :global(.mb) {
			flex: 0 1 auto;
		}
		.start :global(fieldset) {
			flex-wrap: nowrap;
		}
		.start :global(fieldset label) {
			flex: 1 0 auto;
		}
		.mid {
			flex: 1 1 8rem;
		}
		.right {
			flex: 0 1 auto;
		}
		.fbtn {
			display: inline-flex;
		}
		.end {
			display: none;
		}
	}
	/* Before the script takes the row's own switches out of the page on a phone. Without script they
	   stay: the button could not open the Sheet. */
	@media (max-width: 639.98px) and (scripting: enabled) {
		.fold .start,
		.fold .trail {
			display: none;
		}
		.fold .start + .right {
			margin-left: 0;
		}
	}
</style>
