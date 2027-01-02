<script lang="ts">
	// The one-row toolbar of a page of cards: an optional lead (a view switch), a search box and
	// the filters as compact dropdowns ("Kind", "Room", "Job"), all on ONE row from 52rem of page
	// width. Narrower, the filters drop to a second row that scrolls sideways, never a third. A
	// dropdown shows what it holds ("Room: Sanctuary") and is marked on. Under 640px the
	// filters leave the row: one "Filter (n)" button, beside the lead, opens a Sheet that lists
	// every filter as a group of chips (n = filters in force). Search has no heading of
	// its own: the placeholder and the accessible label carry it, Enter searches and the only
	// button is an icon. With `action` it is a GET form (the library, searched on the server);
	// without, it filters as you type. `applied` draws removable chips of what is in force under
	// the row (each a button "Remove filter: <label>"), with a "Clear" link (`onclear`) and the
	// result `count` ("24 people", read out politely). `trigger="chip"` makes the phone's trigger
	// the last chip of the row, "Filters, 2", instead of the "Filter (n)" button; it opens the
	// same Sheet. docs/DESIGN.md "One-row toolbar".
	import { onMount, type Snippet } from 'svelte';
	import Chip from './Chip.svelte';
	import ChipRow from './ChipRow.svelte';
	import Icon from '../Icon.svelte';
	import Sheet from './Sheet.svelte';
	import Field from './Field.svelte';
	import IconButton from './IconButton.svelte';
	import Menu from './Menu.svelte';

	type Option = { value: string; label: string; count?: number; href?: string };
	type Group = {
		key: string;
		/** The dropdown's name: "Kind". */
		label: string;
		/** The first item, which clears it: "Any kind". */
		any: string;
		/** The option in force, '' for none. */
		value: string;
		options: Option[];
		/** The address with no option picked (links) . */
		anyHref?: string;
		/** Without links: called with the value ('' to clear). */
		onpick?: (value: string) => void;
	};

	let {
		label,
		lead,
		leadFold = false,
		filters = [],
		q = $bindable(''),
		searchLabel,
		placeholder,
		action,
		name = 'q',
		hidden = {},
		clearHref,
		applied = [],
		onclear,
		count,
		trigger = 'button',
		tour,
		qTour,
		filtersTour
	}: {
		/** `data-tour` keys (#lib/tours): the whole bar, the search box, the filters. */
		tour?: string;
		qTour?: string;
		filtersTour?: string;
		/** Spoken name of the group of controls: "Search and filter the documents". */
		label: string;
		lead?: Snippet;
		/** The lead is a group of the phone's Sheet too, so a phone's row never shows it. */
		leadFold?: boolean;
		filters?: Group[];
		q?: string;
		/** Accessible name of the search box. Leave out for a bar with no search. */
		searchLabel?: string;
		placeholder?: string;
		/** A GET address: the search is submitted there (Enter or the icon button). */
		action?: string;
		name?: string;
		/** Values kept when the form is submitted (the filters in force). */
		hidden?: Record<string, string>;
		/** Where "Clear" goes; shown only when given (something is in force). */
		clearHref?: string;
		/** What is in force, as removable chips under the row. */
		applied?: { key: string; label: string; onremove: () => void }[];
		/** Called by the "Clear" link beside the applied chips. */
		onclear?: () => void;
		/** The result count in words ("24 people"); `aria-live="polite"`. */
		count?: string;
		/** Phone trigger: today's "Filter (n)" button, or the last chip of the row. */
		trigger?: 'button' | 'chip';
	} = $props();

	const uid = $props.id();
	const items = (g: Group) => [
		{
			label: g.any,
			selected: g.value === '',
			href: g.anyHref,
			onselect: () => g.onpick?.('')
		},
		...g.options.map((o) => ({
			label: o.label,
			selected: g.value === o.value,
			meta: o.count,
			href: o.href,
			onselect: () => g.onpick?.(o.value)
		}))
	];
	const inForce = $derived(filters.filter((g) => g.value !== '').length);
	let narrow = $state(false);
	let sheetOpen = $state(false);
	onMount(() => {
		const mq = matchMedia('(max-width: 639px)');
		const sync = () => {
			narrow = mq.matches;
			if (!narrow) sheetOpen = false;
		};
		sync();
		mq.addEventListener('change', sync);
		return () => mq.removeEventListener('change', sync);
	});
	const word = (g: Group) => g.options.find((o) => o.value === g.value)?.label ?? '';
</script>

<div class="fbw" data-tour={tour}>
	<div
		class="fb"
		class:haslead={!!lead && !leadFold}
		class:leadfold={leadFold}
		role="group"
		aria-label={label}
	>
		{#if lead}<div class="lead">{@render lead()}</div>{/if}
		{#if filters.length}
			<button
				type="button"
				class="fbtn"
				class:asChip={trigger === 'chip'}
				class:on={trigger === 'chip' && inForce > 0}
				aria-haspopup="dialog"
				aria-label={`${trigger === 'chip' ? 'Filters' : 'Filter'}${inForce ? `, ${inForce} in force` : ''}`}
				onclick={() => (sheetOpen = true)}
			>
				{#if trigger === 'chip'}
					<span>Filters{inForce ? `, ${inForce}` : ''}</span>
				{:else}
					<Icon name="list" size={18} stroke={2.2} />
					<span>Filter{inForce ? ` (${inForce})` : ''}</span>
				{/if}
			</button>
		{/if}
		{#if searchLabel}
			{#snippet box()}
				<div class="field">
					<Field
						hideLabel
						label={searchLabel}
						id="fb-q-{uid}"
						type="search"
						{name}
						icon="search"
						{placeholder}
						maxlength={100}
						bind:value={q}
					/>
				</div>
			{/snippet}
			{#if action}
				<form
					class="q"
					method="GET"
					{action}
					role="search"
					data-sveltekit-keepfocus
					data-tour={qTour}
				>
					{#each Object.entries(hidden) as [k, v] (k)}
						{#if v}<input type="hidden" name={k} value={v} />{/if}
					{/each}
					{@render box()}
					<IconButton type="submit" icon="search" label="Search" />
				</form>
			{:else}
				<div class="q" role="search" data-tour={qTour}>{@render box()}</div>
			{/if}
		{/if}
		{#if (filters.length || clearHref) && !narrow}
			<div class="flt" role="group" aria-label="Filters" data-tour={filtersTour}>
				{#each filters as g (g.key)}
					<Menu label={g.label} value={word(g)} items={items(g)} align="start" />
				{/each}
				{#if clearHref}
					<a class="clear" href={clearHref} data-sveltekit-replacestate>Clear</a>
				{/if}
			</div>
		{/if}
	</div>
	{#if applied.length || count}
		<div class="app">
			{#if applied.length}
				<ul class="chips" aria-label="Applied filters">
					{#each applied as a (a.key)}
						<li>
							<button
								type="button"
								class="ap"
								aria-label="Remove filter: {a.label}"
								onclick={a.onremove}
							>
								<span>{a.label}</span>
								<Icon name="close" size={16} stroke={2.4} />
							</button>
						</li>
					{/each}
				</ul>
				{#if onclear}
					<button type="button" class="clear" onclick={onclear}>Clear</button>
				{/if}
			{/if}
			{#if count}<p class="cnt" aria-live="polite">{count}</p>{:else}<p
					class="cnt"
					aria-live="polite"
				></p>{/if}
		</div>
	{/if}
</div>

{#if narrow && (filters.length || clearHref)}
	<Sheet bind:open={sheetOpen} title="Filters">
		<div class="sheetbody">
			{#each filters as g (g.key)}
				<section class="grp" aria-label={g.label}>
					<h3>{g.label}</h3>
					<div class="wrapchips">
						<Chip
							label={g.any}
							selected={g.value === ''}
							href={g.anyHref}
							replace
							onclick={g.anyHref
								? () => (sheetOpen = false)
								: () => (g.onpick?.(''), (sheetOpen = false))}
						/>
						{#each g.options as o (o.value)}
							<Chip
								label={o.label}
								count={o.count}
								selected={g.value === o.value}
								href={o.href}
								replace
								onclick={o.href
									? () => (sheetOpen = false)
									: () => (g.onpick?.(o.value), (sheetOpen = false))}
							/>
						{/each}
					</div>
				</section>
			{/each}
			{#if clearHref}
				<a
					class="clear"
					href={clearHref}
					data-sveltekit-replacestate
					onclick={() => (sheetOpen = false)}
				>
					Clear all
				</a>
			{/if}
		</div>
	</Sheet>
{/if}

<style>
	.fbw {
		container: fb / inline-size;
		min-width: 0;
	}
	.fb {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		min-width: 0;
	}
	.lead {
		flex: none;
		max-width: 100%;
		min-width: 0;
	}
	.q {
		display: flex;
		align-items: center;
		gap: var(--s-1);
		flex: 1 1 14rem;
		min-width: 0;
	}
	.field {
		flex: 1;
		min-width: 0;
	}
	/* Narrow: its own row, one line that scrolls sideways (the room for focus rings is padding). */
	.flt {
		display: flex;
		flex-wrap: nowrap;
		align-items: center;
		gap: var(--s-2);
		flex: 1 1 100%;
		min-width: 0;
		overflow-x: auto;
		padding: var(--s-1);
		margin: calc(var(--s-1) * -1);
		scrollbar-width: none;
		overscroll-behavior-x: contain;
	}
	.flt::-webkit-scrollbar {
		display: none;
	}
	.flt > :global(.mb) {
		flex: none;
		white-space: nowrap;
	}
	.clear {
		display: inline-flex;
		align-items: center;
		flex: none;
		min-height: var(--btn-h);
		padding: 0 var(--s-2);
		color: var(--acc);
		font-weight: var(--w-bold);
		text-decoration: none;
		border-radius: var(--r-sm);
	}
	.clear:hover {
		text-decoration: underline;
	}
	.clear:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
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
	.app {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-2);
		margin-top: var(--s-2);
		min-width: 0;
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
		min-width: 0;
	}
	.ap {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1h);
		min-height: var(--btn-h-sm);
		max-width: 100%;
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-pill);
		background: var(--accbg);
		color: var(--acc);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		cursor: pointer;
	}
	.ap:hover {
		box-shadow: var(--ring-acc);
	}
	.ap:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	button.clear {
		border: 0;
		background: transparent;
		font: inherit;
		font-weight: var(--w-bold);
		cursor: pointer;
	}
	.cnt {
		margin: 0 0 0 auto;
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.sheetbody {
		display: flex;
		flex-direction: column;
		gap: var(--s-5);
		padding-bottom: var(--s-4);
	}
	.grp h3 {
		margin: 0 0 var(--s-2);
		font-size: var(--t-base);
	}
	.wrapchips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	/* Phone: the lead (view switch) and the Filter button share the first row, then search. The row
	   of dropdowns is in the page until the script runs, so it is hidden here, not only in script. */
	@media (max-width: 639.98px) {
		.flt {
			display: none;
		}
		.fbtn {
			display: inline-flex;
			order: 2;
			margin-left: auto;
		}
		/* As the last chip of the row: a pill beside the lead's chips, tinted when filters are in force. */
		.fbtn.asChip {
			margin-left: 0;
			border-radius: var(--r-pill);
			padding: 0 var(--s-3);
			font-size: var(--t-sm);
			font-weight: var(--w-semi);
		}
		.fbtn.asChip.on {
			background: var(--accbg);
		}
		.lead {
			order: 1;
		}
		.q {
			order: 3;
		}
		.haslead .q {
			flex-basis: 100%;
		}
		.q {
			flex-basis: 8rem;
		}
	}
	/* Before the script takes them out of the page: the Sheet holds them on a phone. */
	@media (max-width: 639.98px) and (scripting: enabled) {
		.flt,
		.leadfold .lead {
			display: none;
		}
	}
	@container fb (min-width: 52rem) {
		.flt {
			flex: none;
			overflow: visible;
			padding: 0;
			margin: 0;
		}
	}
</style>
