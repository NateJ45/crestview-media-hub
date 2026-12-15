<script lang="ts">
	// One group on a settings page (DESIGN.md "Settings groups and rows"). The heading line is what
	// makes the page readable at a glance: the title as a small grey caps label (the calmer hub,
	// DESIGN.md "Cards and section labels"), and a quiet state ("On", "5 devices") on the right. The
	// icon tile (`sem`) draws only with `tile`. Under it ONE flat panel holds `SettingRow`s divided by
	// hairlines, or padded free content with `pad="body"`. One panel per topic, never a boxed card
	// per setting.
	import type { Snippet } from 'svelte';
	import { setContext } from 'svelte';
	import IconTile from './IconTile.svelte';

	let {
		id,
		title,
		help,
		sem,
		tile = false,
		state,
		tone = 'neutral',
		tour,
		pad = 'rows',
		dim = false,
		action,
		order,
		children
	}: {
		/** Place in a one-column phone stack when its `.split-col` dissolves (app.css). */
		order?: number;
		/** Anchor for links into the page (`#notifications`); the heading id is `<id>-h`. */
		id?: string;
		title: string;
		help?: string;
		/** A key of `src/lib/semantics.ts`: the coloured icon tile that says what the group is. */
		sem?: string;
		/** Draw the icon tile for `sem` (default off). */
		tile?: boolean;
		/** Where this group stands, in a word or two ("On", "5 devices"), shown as a chip on the
		 * heading line so the page reads at a glance. */
		state?: string;
		tone?: 'neutral' | 'info' | 'ok' | 'warn';
		tour?: string;
		/** `rows`: the panel has no padding, so each `SettingRow` pads itself. `body`: padded
		 * free content (a table, a form). */
		pad?: 'rows' | 'body' | 'bare';
		/** A link or quiet button on the heading's line. */
		/** A master switch: every row after the first is drawn quieter and made `inert`, with a hint
		 * under the first row. Rows never disappear. */
		dim?: boolean;
		action?: Snippet;
		children: Snippet;
	} = $props();

	// Rows ask for their place in order: with `dim`, every row after the first is quiet and inert.
	let seen = 0;
	setContext('settings-group', {
		isDimmed: () => dim,
		place: () => seen++
	});
</script>

<section class="sg" style:order {id} aria-labelledby={id ? `${id}-h` : undefined} data-tour={tour}>
	<header class:has-icon={!!sem && tile} class:has-help={!!help}>
		{#if sem && tile}<span class="icon"><IconTile {sem} size="md" /></span>{/if}
		<div class="words">
			<h2 id={id ? `${id}-h` : undefined}>{title}</h2>
			{#if help}<p class="help">{help}</p>{/if}
		</div>
		{#if state || action}
			<div class="end">
				{#if state}<span class="state tone-{tone}">{state}</span>{/if}
				{@render action?.()}
			</div>
		{/if}
	</header>
	<div class="panel" class:body={pad === 'body'} class:bare={pad === 'bare'} class:dim>
		{@render children()}
		{#if dim}<p class="dimhint">Turn this on to change these</p>{/if}
	</div>
</section>

<style>
	.sg {
		container: sgroup / inline-size;
		display: grid;
		gap: var(--s-3);
		min-width: 0;
		scroll-margin-top: calc(var(--rail-top, 0px) + var(--s-4));
	}
	/* Icon, title and the chip or action on one line; the help wraps under the title. A grid, so
	   on a phone the chip and the Edit button keep their place on the title line instead of
	   dropping onto lines of their own (2026-12-10). */
	header {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--s-1) var(--s-3);
		padding-inline: var(--s-h);
	}
	header.has-icon {
		grid-template-columns: auto minmax(0, 1fr) auto;
	}
	.words {
		display: contents;
	}
	.icon {
		display: flex;
	}
	h2 {
		grid-column: -3;
	}
	.end {
		grid-column: -2;
	}
	.has-help .icon,
	.has-help .end {
		grid-row: 1 / span 2;
	}
	.has-help .icon {
		align-self: start;
	}
	.has-help h2 {
		align-self: end;
	}
	.help {
		grid-column: -3;
		grid-row: 2;
	}
	/* A narrow group: the icon sits beside the title only, and the help takes the full width. */
	@container sgroup (max-width: 30rem) {
		.has-help .icon,
		.has-help .end {
			grid-row: 1;
			align-self: center;
		}
		.has-help h2 {
			align-self: center;
		}
		.help {
			grid-column: 1 / -1;
		}
	}
	.end {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		justify-content: end;
		gap: var(--s-2) var(--s-3);
		flex: none;
	}
	/* The state is words, not a pill; colour only where it is status (on, needs a look). */
	.state {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.state.tone-ok {
		color: var(--ok);
	}
	.state.tone-warn {
		color: var(--warn);
		font-weight: var(--w-semi);
	}
	.state.tone-info {
		color: var(--acc);
	}
	/* A plain link in the header (Help and reset): the touch target grows, the look stays. */
	.end > :global(a) {
		position: relative;
	}
	.end > :global(a)::after {
		content: '';
		position: absolute;
		inset: calc(-1 * var(--s-3)) calc(-1 * var(--s-2));
	}
	h2 {
		margin: 0;
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
		color: var(--ink3);
	}
	.help {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-regular);
		line-height: var(--lh-body);
		color: var(--ink2);
		max-width: 62ch;
		text-wrap: pretty;
	}
	/* Flat on purpose: a hairline ring, no lift, no tinted header. The page behind is the step
	   darker colour, so the panel still reads as a sheet. */
	.panel {
		min-width: 0;
		background: var(--sf);
		border-radius: var(--r-lg);
		box-shadow: /* raw-ok: layered ring and drop shadow with no matching token */
			0 0 0 1px color-mix(in srgb, var(--ln) 70%, transparent),
			var(--elev-flat);
		overflow: hidden;
	}
	/* A hairline between rows (and between a list and the row after it). */
	.panel:not(.body) > :global(* + *) {
		border-top: 1px solid var(--ln);
	}
	/* Master switch off: the rows after the first are quieter and inert (never removed). The hint
	   is drawn right under the first row. */
	.panel.dim {
		display: flex;
		flex-direction: column;
	}
	.dimhint {
		order: 1;
		margin: 0;
		padding: var(--s-2) var(--card-pad);
		font-size: var(--t-sm);
		color: var(--ink3);
	}
	.panel.dim > :global(:first-child) {
		order: 0;
	}
	.panel.dim > :global(:nth-child(n + 2)) {
		order: 2;
	}
	.panel.dim > .dimhint {
		order: 1;
		padding-top: 0;
	}
	/* `bare`: the group's children are cards of their own (set-up guides), so no panel is drawn
	   around them: a card never sits inside a card. */
	.panel.bare {
		display: grid;
		gap: var(--s-4);
		background: none;
		border-radius: 0;
		box-shadow: none;
		overflow: visible;
	}
	.panel.bare > :global(* + *) {
		border-top: 0;
	}
	/* Padded free content: several fields or blocks stack with room between them. */
	.panel.body {
		display: grid;
		gap: var(--s-5);
		padding: var(--card-pad);
	}
</style>
