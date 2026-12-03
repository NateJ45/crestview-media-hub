<script lang="ts">
	// The slim top of a console page (the cue grid order page, This Sunday): a back link, the
	// title and one status line on a single row, then whatever the page puts beside them
	// (`children`, inline) and on the right (`end`, controls or actions). The long lede lives in
	// the page's inspector or a disclosure, never in a paragraph that pushes the content down.
	// The tour strip is a row of its own under the header. `stackEnd` puts `end` on a row of its own
	// at every width, for controls whose width changes with what is picked (a set of options that
	// grows or shrinks): they must never hop between the title row and the next. One h1 per page. docs/DESIGN.md "Cue grid and station tiles".
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import Icon from '../Icon.svelte';
	import IconTile from './IconTile.svelte';
	import TourSlot from '../tours/TourSlot.svelte';
	import { semKeyForPath } from '#lib/semantics.js';
	import { tuck } from '#lib/page-title.svelte.js';

	let {
		title,
		status,
		back,
		children,
		end,
		stackEnd = false
	}: {
		title: string;
		status?: string;
		back?: { href: string; label: string };
		children?: Snippet;
		end?: Snippet;
		stackEnd?: boolean;
	} = $props();
	const tile = $derived(semKeyForPath(page.url.pathname));
</script>

<header class="sh">
	<div class="l" data-vt-detail>
		{#if back}
			<a class="back" href={back.href}>
				<span class="flip"><Icon name="arrow-right" size={18} stroke={2.4} /></span>{back.label}
			</a>
		{/if}
		{#if tile}<IconTile sem={tile} size="md" />{/if}
		<span class="t" data-tuck use:tuck={title}>
			<h1>{title}</h1>
			<TourSlot part="help" />
		</span>
		{#if status}<p class="status">{status}</p>{/if}
		{#if children}{@render children()}{/if}
	</div>
	{#if end}<div class="r" class:stack={stackEnd}>{@render end()}</div>{/if}
</header>
<TourSlot part="strip" />

<style>
	.sh {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-1) var(--s-4);
		min-width: 0;
	}
	.l {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 var(--s-4);
		min-width: 0;
	}
	.r {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		min-width: 0;
	}
	.r.stack {
		flex: 1 1 100%;
	}
	.back {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		text-decoration: none;
		color: var(--ink2);
	}
	.back:hover {
		color: var(--acc);
	}
	.back:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
		border-radius: var(--r-sm);
	}
	.flip {
		display: inline-flex;
		transform: scaleX(-1);
	}
	h1 {
		font-family: var(--sans);
		font-weight: var(--w-bold);
		font-size: var(--t-lg);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-tight);
		color: var(--ink);
	}
	/* The help "?" always sits right after the title. */
	.t {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		min-width: 0;
	}
	.status {
		margin: 0;
		color: var(--ink3);
		font-size: var(--t-sm);
	}
	@media (max-width: 719.98px) {
		h1 {
			font-size: var(--t-lg);
		}
		.l {
			gap: 0 var(--s-3);
		}
	}
</style>
