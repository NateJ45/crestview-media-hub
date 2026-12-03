<script lang="ts">
	// One row in a list (Sundays, people, lessons, logs). Put rows in <ul class="ui-list">.
	// `href` makes the row one link with a chevron. `leading` is a date block, number or
	// avatar; `trailing` holds badges or a button (not with `href`: one target per row).
	// `status` is a chip under the detail, for a state that belongs to the row itself
	// (sent, failed) when the right-hand side already holds the row's one action.
	import type { Snippet } from 'svelte';
	import Icon from '../Icon.svelte';
	import IconTile from './IconTile.svelte';
	import { appear, leave } from '#lib/motion.js';

	let {
		title,
		meta,
		href,
		current = false,
		sem,
		leading,
		trailing,
		status
	}: {
		title: string;
		meta?: string;
		href?: string;
		/** Highlights the row (the signed-in person, the next Sunday). */
		current?: boolean;
		/** A key in #lib/semantics.ts: an icon tile for this kind of row (unless `leading`). */
		sem?: string;
		leading?: Snippet;
		trailing?: Snippet;
		status?: Snippet;
	} = $props();

	const external = $derived(!!href && /^https?:\/\//.test(href));
</script>

<li class="li" class:current in:appear out:leave>
	<svelte:element
		this={href ? 'a' : 'div'}
		{href}
		target={external ? '_blank' : undefined}
		rel={external ? 'noopener' : undefined}
		class="row"
		class:link={!!href}
	>
		{#if leading}<span class="lead">{@render leading()}</span>
		{:else if sem}<span class="lead"><IconTile {sem} /></span>{/if}
		<span class="text">
			<span class="title">{title}</span>
			{#if meta}<span class="meta">{meta}</span>{/if}
			{#if status}<span class="status">{@render status()}</span>{/if}
		</span>
		{#if trailing}<span class="trail">{@render trailing()}</span>{/if}
		{#if href}<span class="chev" aria-hidden="true"><Icon name="chevron" size={20} /></span>{/if}
	</svelte:element>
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
	.link {
		transition: background-color var(--dur-1) var(--press);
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
	.title {
		font-weight: var(--w-bold);
		line-height: var(--lh-snug);
	}
	.meta {
		font-size: var(--t-sm);
		color: var(--ink2);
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
		.row:has(.trail) {
			flex-wrap: wrap;
		}
		.row:has(.trail) .trail {
			flex-basis: 100%;
			justify-content: flex-start;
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
	}
</style>
