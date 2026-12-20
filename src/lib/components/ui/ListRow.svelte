<script lang="ts">
	// One row in a list (Sundays, people, lessons, logs). Put rows in <ul class="ui-list">.
	// `href` makes the row one link with a chevron. `leading` is a date block, number or
	// avatar; `trailing` holds badges or a button (not with `href`: one target per row).
	// `status` is a chip under the detail, for a state that belongs to the row itself
	// (sent, failed) when the right-hand side already holds the row's one action.
	// The phone row (DESIGN.md "Phone kit", "Phone list row"): name first, ONE muted line of at
	// most two facts, one status or one action at the right, then the chevron. 56px on a phone
	// (`size="dense"` 48px for short and choosing lists); the muted line keeps to one line
	// (`metaLines={2}` where the second line is the reason the row exists, `all` to never cut it).
	// `onclick` (or `as="button"`) makes the row one button instead of a link.
	// `variant="sentence"`: a history row. The title is a plain sentence that may take two
	// lines, and `trailing` (the time) sits at the top right.
	// `action`: a control of the row's own beside a link or button row (Archive), drawn outside
	// the link so it never sits inside it (a button in a link is invalid and reads as its name).
	import type { Snippet } from 'svelte';
	import Icon from '../Icon.svelte';
	import IconTile from './IconTile.svelte';
	import { appear, leave } from '#lib/motion.js';
	import { optionalMenu, type CtxSpec } from './context-menu.svelte.js';

	let {
		title,
		meta,
		facts,
		href,
		onclick,
		as,
		size = 'default',
		metaLines = 1,
		titleLines = 2,
		variant = 'default',
		selected = false,
		current = false,
		sem,
		plainTile = false,
		leading,
		trailing,
		status,
		action,
		menu
	}: {
		title: string;
		meta?: string;
		/** The muted line as separate facts, joined by a dot: a phone shows the first two. */
		facts?: (string | null | undefined | false)[];
		href?: string;
		/** The row is one button (opens a sheet, picks a person). Not with `href`. */
		onclick?: (e: MouseEvent) => void;
		/** The element the row is. Default: a link with `href`, a button with `onclick`. */
		as?: 'a' | 'button';
		/** Phone height: 56px, or `dense` 48px (short lists, lists for choosing). */
		size?: 'default' | 'dense';
		/** Lines the muted line may take on a phone; `all` never cuts it (a description with nowhere
		 *  else to be read, in Large text). */
		metaLines?: 1 | 2 | 'all';
		/** `all`: a name that is the point of the row (an event) is never cut on a phone. */
		titleLines?: 2 | 'all';
		/** `sentence`: a history row (plain two-line title, time at the top right). */
		variant?: 'default' | 'sentence';
		/** The record open beside the list (a desktop pane): tinted, `aria-current`. */
		selected?: boolean;
		/** Highlights the row (the signed-in person, the next Sunday). */
		current?: boolean;
		/** A key in #lib/semantics.ts: a plain icon for this kind of row (unless `leading`; jobs and status keep their colour). */
		sem?: string;
		/** Never the job tint on the icon, though the key's hue is a job (a row beside rows that are plain). */
		plainTile?: boolean;
		leading?: Snippet;
		trailing?: Snippet;
		status?: Snippet;
		/** A control beside the row, outside its link or button (DESIGN.md "List row"). */
		action?: Snippet;
		/** The row's own right-click menu (DESIGN.md "Context menus"): its items, the link's
		 *  open, new tab and copy link first. Without it a link row gets the hub's link menu. */
		menu?: () => CtxSpec | null;
	} = $props();

	const external = $derived(!!href && /^https?:\/\//.test(href));
	const tag = $derived(as ?? (href ? 'a' : onclick ? 'button' : 'div'));
	const shownFacts = $derived((facts ?? []).filter((f): f is string => !!f));
</script>

<li
	class="li {size} {variant}"
	class:current
	class:selected
	class:has-action={!!action}
	in:appear
	out:leave
>
	<!-- svelte-ignore a11y_no_static_element_interactions (a link or a button whenever it has onclick) -->
	<svelte:element
		this={tag}
		href={tag === 'a' ? href : undefined}
		type={tag === 'button' ? 'button' : undefined}
		target={external ? '_blank' : undefined}
		rel={external ? 'noopener' : undefined}
		aria-current={selected ? 'true' : undefined}
		class="row"
		class:link={tag !== 'div'}
		class:two={metaLines === 2}
		class:all={metaLines === 'all'}
		class:fulltitle={titleLines === 'all'}
		{onclick}
		use:optionalMenu={menu}
	>
		{#if leading}<span class="lead">{@render leading()}</span>
		{:else if sem}<span class="lead"><IconTile {sem} plain={plainTile} /></span>{/if}
		<span class="text">
			<span class="title">{title}</span>
			{#if meta}<span class="meta">{meta}</span>{/if}
			{#if shownFacts.length}
				<span class="meta facts">
					{#each shownFacts as f, i (i)}<span class="fact">{f}</span>{/each}
				</span>
			{/if}
			{#if status}<span class="status">{@render status()}</span>{/if}
		</span>
		{#if trailing}<span class="trail">{@render trailing()}</span>{/if}
		{#if tag !== 'div'}
			<span class="chev" aria-hidden="true"><Icon name="chevron" size={20} /></span>
		{/if}
	</svelte:element>
	{#if action}<span class="act">{@render action()}</span>{/if}
</li>

<style>
	.row {
		display: flex;
		align-items: center;
		gap: var(--s-4);
		min-height: var(--row-list);
		padding: var(--s-2) var(--card-pad);
		color: var(--ink);
		text-decoration: none;
	}
	button.row {
		width: 100%;
		border: 0;
		background: transparent;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.row:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: -3px; /* raw-ok: the ring sits inside the row */
	}
	.link {
		transition: background-color var(--dur-1) var(--press);
	}
	/* A row with a control of its own: the link fills the row, the control sits after it, and
	   the hover tint covers both so it still reads as one row. */
	.has-action {
		display: flex;
		align-items: center;
	}
	.has-action > .row {
		flex: 1;
		min-width: 0;
	}
	.has-action:has(.link:hover) {
		background: var(--sf2);
	}
	.act {
		flex: none;
		display: flex;
		align-items: center;
		padding-right: var(--card-pad);
	}
	/* The record open beside the list. */
	.selected .row {
		background: var(--accbg);
	}
	.selected .title {
		color: var(--acc);
		font-weight: var(--w-semi);
	}
	.link:hover {
		background: var(--sf2);
	}
	.link:active {
		background: var(--sf2);
	}
	.chev {
		transition: transform var(--dur-2) var(--ease-out);
	}
	@media (hover: hover) {
		.link:hover .chev {
			transform: translateX(3px);
		}
	}
	.current .row {
		background: var(--youbg);
		box-shadow: inset 4px 0 0 var(--sky);
	}
	.lead {
		flex-shrink: 0;
		display: flex;
	}
	.text {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
	}
	/* Two weights in a list: regular here, one bold for the selected row (the calmer hub). */
	.title {
		font-weight: var(--w-regular);
		line-height: var(--lh-snug);
	}
	.meta {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	/* Facts: a drawn dot between them, so a screen reader hears the words only. */
	.fact + .fact::before {
		content: '';
		display: inline-block;
		width: var(--s-h);
		height: var(--s-h);
		margin: 0 var(--s-2);
		border-radius: 50%;
		background: currentColor;
		vertical-align: middle;
		opacity: 0.7;
	}
	/* A history row: a plain sentence, the time at the top right. */
	.sentence .row {
		align-items: flex-start;
	}
	.sentence .title {
		font-weight: var(--w-regular);
		line-height: var(--lh-body);
	}
	.sentence .trail {
		color: var(--ink3);
		font-size: var(--t-xs);
		white-space: nowrap;
	}
	.sentence .row:has(.trail) {
		flex-wrap: nowrap;
	}
	/* The phone row: 56px (48px dense), the title up to two lines, the muted line one line of
	   at most two facts. */
	@media (max-width: 719.98px) {
		.row {
			min-height: var(--row-phone);
			gap: var(--s-3);
		}
		.dense .row {
			min-height: var(--row-list);
		}
		.title {
			display: -webkit-box;
			-webkit-box-orient: vertical;
			-webkit-line-clamp: 2;
			line-clamp: 2;
			overflow: hidden;
		}
		.meta {
			overflow: hidden;
			white-space: nowrap;
			text-overflow: ellipsis;
		}
		.two .meta {
			display: -webkit-box;
			-webkit-box-orient: vertical;
			-webkit-line-clamp: 2;
			line-clamp: 2;
			white-space: normal;
		}
		.all .meta {
			white-space: normal;
		}
		.fulltitle .title {
			display: block;
			overflow: visible;
		}
		.fact:nth-child(n + 3) {
			display: none;
		}
	}
	.status {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin-top: var(--s-1);
	}
	/* A status snippet that rendered nothing takes no room. */
	.status:not(:has(*)) {
		display: none;
	}
	/* On a 320px phone the text column is narrower than a long chip: let it wrap. */
	.status :global(.badge) {
		white-space: normal;
	}
	/* A phone row stays one line while the text keeps about 5.5rem beside the trailing
	   chips; only when they cannot fit does the trailing part drop to its own line, at the
	   right. */
	.row:has(.trail) {
		flex-wrap: wrap;
		row-gap: var(--s-2);
	}
	.row:has(.trail) .text {
		flex: 1 1 5.5rem;
	}
	.trail {
		flex-shrink: 0;
		margin-left: auto;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: flex-end;
		gap: var(--s-2);
	}
	.chev {
		flex-shrink: 0;
		color: var(--ink3);
		display: flex;
	}
	/* The row's own width decides, so a narrow side column wraps the same as a phone. */
	li {
		container-type: inline-size;
	}
	@container (max-width: 20rem) {
		/* The control beside the row has room of its own: the name keeps the width. */
		.has-action > .row {
			padding-right: 0;
		}
		.row:has(.trail) {
			flex-wrap: wrap;
		}
		.row:has(.trail) .trail {
			flex-basis: 100%;
			justify-content: flex-start;
			order: 2;
		}
		/* The chevron stays beside the name; the dropped chips go under both. */
		.row:has(.trail) .chev {
			order: 1;
		}
		/* With a leading tile, the control lines up under the text, not under the tile. */
		.row:has(.lead):has(.trail):not(:has(.chev)) {
			display: grid;
			grid-template-columns: auto minmax(0, 1fr);
			row-gap: var(--s-2);
		}
		.row:has(.lead):has(.trail):not(:has(.chev)) .trail {
			grid-column: 2;
		}
		/* One icon button is not worth a line of its own: it stays beside the name. */
		.row:has(.trail :global(.ib)):not(:has(.trail :global(:is(.btn, .badge, .chip, form)))) {
			display: flex;
			flex-wrap: nowrap;
		}
		.row:has(.trail :global(.ib)):not(:has(.trail :global(:is(.btn, .badge, .chip, form)))) .trail {
			flex-basis: auto;
			order: 0;
		}
	}
</style>
