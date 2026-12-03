<script lang="ts">
	// One group on a settings page (DESIGN.md "Settings groups and rows"). The heading line is what
	// makes the page readable at a glance: a coloured icon tile (`sem`), the title, and a state chip
	// ("On", "5 devices") on the right. Under it ONE flat panel holds `SettingRow`s divided by
	// hairlines, or padded free content with `pad="body"`. One panel per topic, never a boxed card
	// per setting.
	import type { Snippet } from 'svelte';
	import Badge from './Badge.svelte';
	import IconTile from './IconTile.svelte';

	let {
		id,
		title,
		help,
		sem,
		state,
		tone = 'neutral',
		tour,
		pad = 'rows',
		action,
		children
	}: {
		/** Anchor for links into the page (`#notifications`); the heading id is `<id>-h`. */
		id?: string;
		title: string;
		help?: string;
		/** A key of `src/lib/semantics.ts`: the coloured icon tile that says what the group is. */
		sem?: string;
		/** Where this group stands, in a word or two ("On", "5 devices"), shown as a chip on the
		 * heading line so the page reads at a glance. */
		state?: string;
		tone?: 'neutral' | 'info' | 'ok' | 'warn';
		tour?: string;
		/** `rows`: the panel has no padding, so each `SettingRow` pads itself. `body`: padded
		 * free content (a table, a form). */
		pad?: 'rows' | 'body';
		/** A link or quiet button on the heading's line. */
		action?: Snippet;
		children: Snippet;
	} = $props();
</script>

<section class="sg" {id} aria-labelledby={id ? `${id}-h` : undefined} data-tour={tour}>
	<header>
		{#if sem}<IconTile {sem} size="md" />{/if}
		<div class="words">
			<h2 id={id ? `${id}-h` : undefined}>{title}</h2>
			{#if help}<p class="help">{help}</p>{/if}
		</div>
		{#if state || action}
			<div class="end">
				{#if state}<Badge {tone}>{state}</Badge>{/if}
				{@render action?.()}
			</div>
		{/if}
	</header>
	<div class="panel" class:body={pad === 'body'}>{@render children()}</div>
</section>

<style>
	.sg {
		container: sgroup / inline-size;
		display: grid;
		gap: var(--s-3);
		min-width: 0;
		scroll-margin-top: calc(var(--rail-top, 0px) + var(--s-4));
	}
	header {
		display: flex;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		padding-inline: var(--s-h);
	}
	.words {
		display: grid;
		gap: var(--s-h);
		flex: 1 1 auto;
		min-width: 0;
	}
	.end {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		justify-content: end;
		gap: var(--s-2) var(--s-3);
		flex: none;
	}
	h2 {
		margin: 0;
		font-size: var(--t-lg);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
		letter-spacing: var(--track-head);
		color: var(--ink);
	}
	.help {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-regular);
		color: var(--ink3);
		max-width: 52ch;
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
	/* Padded free content: several fields or blocks stack with room between them. */
	.panel.body {
		display: grid;
		gap: var(--s-5);
		padding: var(--card-pad);
	}
</style>
