<script lang="ts">
	// One group on a settings page (DESIGN.md "Settings groups and rows"): a quiet heading and a
	// line of help sit OUTSIDE a single flat panel, and the panel holds `SettingRow`s divided by
	// hairlines. One panel per topic, not one boxed card per setting: the page reads as a
	// calm form, not a pile of equal boxes. `pad="flush"` is for lists whose rows draw their own
	// padding (`ListRow`).
	import type { Snippet } from 'svelte';

	let {
		id,
		title,
		help,
		tour,
		pad = 'rows',
		action,
		children
	}: {
		/** Anchor for links into the page (`#notifications`); the heading id is `<id>-h`. */
		id?: string;
		title: string;
		help?: string;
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
		<div class="words">
			<h2 id={id ? `${id}-h` : undefined}>{title}</h2>
			{#if help}<p class="help">{help}</p>{/if}
		</div>
		{@render action?.()}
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
		align-items: end;
		justify-content: space-between;
		gap: var(--s-2) var(--s-4);
		padding-inline: 2px;
	}
	.words {
		display: grid;
		gap: 2px;
		min-width: 0;
	}
	h2 {
		margin: 0;
		font-size: var(--t-md);
		font-weight: 600;
		line-height: 1.3;
		letter-spacing: -0.005em;
		color: var(--ink);
	}
	.help {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: 400;
		color: var(--ink3);
		max-width: 52ch;
	}
	/* Flat on purpose: a hairline ring, no lift, no tinted header. The page behind is the step
	   darker colour, so the panel still reads as a sheet. */
	.panel {
		min-width: 0;
		background: var(--sf);
		border-radius: var(--r-lg);
		box-shadow:
			0 0 0 1px color-mix(in srgb, var(--ln) 70%, transparent),
			var(--elev-flat);
		overflow: hidden;
	}
	/* A hairline between rows (and between a list and the row after it). */
	.panel:not(.body) > :global(* + *) {
		border-top: 1px solid var(--ln);
	}
	.panel.body {
		padding: var(--card-pad);
	}
</style>
