<script lang="ts">
	// One tile of the console (docs/DESIGN.md "Cue grid and station tiles"): a dark face with
	// what the tile is about, centred and large, and a full-width coloured label bar along the
	// bottom with an icon, a word and (on a cue tile) its number. The order page's cue grid, This
	// Sunday's station boards and its schedule strip all use it, so the two pages read as one
	// tool. Colour is always beside an icon and a word; a lamp is a shape plus a word.
	//
	// `as="button"` makes a selectable tile (aria-pressed, a visible ring, "Selected" for screen
	// readers); `as="a"` a link; `as="div"` a plain station. It fills the cell it sits in.
	import type { Snippet } from 'svelte';
	import Icon from '../Icon.svelte';
	import { rise } from '#lib/motion.js';
	import type { IconName } from '#lib/cue-grid.js';

	let {
		color,
		icon,
		label,
		num,
		section,
		selected = false,
		tag,
		tagIcon,
		tagColor,
		tagCompact = false,
		lamp,
		lampState = 'notyet',
		as = 'div',
		href,
		id,
		tabindex,
		you = false,
		lit = false,
		onclick,
		onkeydown,
		dataIndex,
		children
	}: {
		/** The bar's colour as a CSS value: `var(--k-song)`, `var(--sound)`. Ink on it is `--kink`. */
		color: string;
		icon: IconName;
		/** The bar's word: Music, Sound... */
		label: string;
		/** The cue number, on a cue tile. */
		num?: number;
		/** The section's name, on the first tile of a section. */
		section?: string;
		selected?: boolean;
		/** A corner tag top left ("Cue", "Yours") and its icon and colour. */
		tag?: string;
		tagIcon?: IconName;
		tagColor?: string;
		/** Show the tag as its icon alone (the word stays for screen readers and the tooltip). */
		tagCompact?: boolean;
		/** A lamp word top right (Confirmed, Not yet, Needed) with its state. */
		lamp?: string;
		lampState?: 'confirmed' | 'needed' | 'notyet';
		as?: 'button' | 'a' | 'div';
		href?: string;
		id?: string;
		tabindex?: number;
		/** This is the viewer's own tile: outlined. */
		you?: boolean;
		/** The lamp just changed because the rota did: it glows once. */
		lit?: boolean;
		onclick?: (e: MouseEvent) => void;
		onkeydown?: (e: KeyboardEvent) => void;
		/** Its place in the grid (0-based), for arrow-key movement. */
		dataIndex?: number;
		children: Snippet;
	} = $props();
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<svelte:element
	this={as}
	class="tile"
	class:sel={selected}
	class:you
	class:lit
	class:sweep={as !== 'div'}
	{id}
	{href}
	{tabindex}
	type={as === 'button' ? 'button' : undefined}
	aria-pressed={as === 'button' ? selected : undefined}
	{onclick}
	{onkeydown}
	data-i={dataIndex}
	style:--bar={color}
	style:--tagc={tagColor ?? 'var(--bar)'}
	style:--sweep-c={color}
>
	<span class="face">
		{#if lamp}
			{#key lamp}
				<span class="lamp" data-state={lampState} in:rise={{ duration: 160, y: 4 }}>
					<i class="bulb" aria-hidden="true"></i>{lamp}
				</span>
			{/key}
		{/if}
		{#if selected && as === 'button'}
			<span class="pick" aria-hidden="true"><Icon name="check" size={16} stroke={3} /></span>
			<span class="visually-hidden">Selected. </span>
		{/if}
		<span class="inner">
			{#if section}<span class="sec">{section}</span>{/if}
			{@render children()}
		</span>
	</span>
	<span class="bar">
		<Icon name={icon} size={18} stroke={2.2} />
		{#if num !== undefined}<span class="n">{num}</span>{/if}
		<span class="word">{label}</span>
		{#if tag}
			<span class="tag" class:compact={tagCompact} title={tagCompact ? tag : undefined}>
				{#if tagIcon}<Icon name={tagIcon} size={tagCompact ? 14 : 16} stroke={2.4} />{/if}
				<span class={tagCompact ? 'visually-hidden' : 'tw'}>{tag}</span>
			</span>
		{/if}
	</span>
	<span class="ring" aria-hidden="true"></span>
</svelte:element>

<style>
	.tile {
		position: relative;
		display: flex;
		flex-direction: column;
		width: 100%;
		height: 100%;
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
		border-radius: var(--r-md);
		background: var(--face);
		color: var(--faceink);
		font: inherit;
		text-align: center;
		text-decoration: none;
		cursor: default;
		overflow: hidden;
		isolation: isolate;
		container: tile / inline-size;
		box-shadow: inset 0 0 0 1px var(--side-line);
		transition:
			transform var(--dur-1) var(--ease-out),
			box-shadow var(--dur-2) var(--ease-out);
	}
	button.tile,
	a.tile {
		cursor: pointer;
	}
	button.tile:hover,
	a.tile:hover {
		transform: translateY(-1px);
	}
	button.tile:active,
	a.tile:active {
		transform: scale(0.985);
	}
	.tile:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 3px;
	}
	/* The ring is its own layer so selecting only moves opacity and scale. */
	.ring {
		position: absolute;
		inset: 0;
		border-radius: inherit;
		pointer-events: none;
		box-shadow:
			inset 0 0 0 3px var(--faceink),
			inset 0 0 0 5px var(--bar);
		opacity: 0;
		transform: scale(1.03);
		transition:
			opacity var(--dur-2) var(--ease-out),
			transform var(--dur-2) var(--ease-out);
	}
	.sel .ring,
	.you .ring {
		opacity: 1;
		transform: none;
	}
	.face {
		position: relative;
		flex: 1;
		min-height: 3rem;
		overflow: hidden;
		display: grid;
		place-items: center;
		padding: var(--s-2) var(--s-3);
		/* The bar's colour washes the navy a little, so each tile has its own identity. */
		background: color-mix(in srgb, var(--bar) 20%, var(--face));
	}
	.inner {
		display: grid;
		gap: var(--s-1);
		justify-items: center;
		max-width: 100%;
		min-width: 0;
	}
	.lamp,
	.pick {
		position: absolute;
		top: var(--s-2);
		display: inline-flex;
		align-items: center;
		gap: 5px;
		max-width: calc(100% - var(--s-4));
		padding: 1px 8px 1px 6px;
		border-radius: var(--r-pill);
		font-size: var(--t-xs);
		font-weight: 700;
		line-height: 1.5;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.tag {
		margin-left: auto;
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 0 8px 0 6px;
		border-radius: var(--r-pill);
		background: var(--kink);
		color: var(--bar);
		font-size: var(--t-xs);
		font-weight: 700;
		line-height: 1.6;
	}
	/* A narrow tile keeps the tag as its icon; the word stays for screen readers. */
	@container tile (max-width: 11rem) {
		.tag:not(.compact) {
			width: 1.5rem;
			height: 1.5rem;
			padding: 0;
			justify-content: center;
		}
		.tag .tw {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
	}
	.tag.compact {
		width: 1.5rem;
		height: 1.5rem;
		padding: 0;
		justify-content: center;
		border-radius: 50%;
		background: var(--tagc);
		color: var(--kink);
		box-shadow:
			0 0 0 2px var(--bar),
			0 0 0 3px var(--kink);
	}
	.lamp {
		right: var(--s-2);
		background: var(--sf);
		color: var(--ink2);
	}
	.pick {
		right: var(--s-2);
		padding: 2px;
		background: var(--faceink);
		color: var(--face);
	}
	.bulb {
		width: 10px;
		height: 10px;
		border-radius: 3px;
		flex: none;
		box-shadow: inset 0 0 0 2px var(--ink3);
	}
	.lamp[data-state='confirmed'] {
		color: var(--ok);
	}
	.lamp[data-state='confirmed'] .bulb {
		background: var(--ok);
		box-shadow: none;
	}
	.lamp[data-state='needed'] {
		color: var(--warn);
	}
	.lamp[data-state='needed'] .bulb {
		background: var(--warn);
		box-shadow: none;
	}
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 2px var(--s-2);
		min-height: 2rem;
		padding: var(--s-1) var(--s-3);
		background: var(--bar);
		color: var(--kink);
		font-size: var(--t-sm);
		font-weight: 700;
		text-align: left;
		line-height: 1.25;
	}
	.n {
		font-variant-numeric: tabular-nums lining-nums;
	}
	.word {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.sec {
		font-size: var(--t-xs);
		font-weight: 700;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		opacity: 0.85;
		line-height: 1.2;
	}
	.sec + :global(.t-title) {
		-webkit-line-clamp: 1;
		line-clamp: 1;
	}
	@media (prefers-reduced-motion: reduce) {
		.tile,
		.ring {
			transition: opacity var(--dur-1) linear;
		}
		button.tile:hover,
		a.tile:hover,
		button.tile:active,
		a.tile:active {
			transform: none;
		}
		.ring {
			transform: none;
		}
	}
	@media (prefers-reduced-motion: no-preference) {
		.lit .bulb {
			animation: glow 560ms var(--ease-out) 1;
		}
	}
	@keyframes glow {
		35% {
			box-shadow: 0 0 0 6px color-mix(in srgb, currentColor 30%, transparent);
		}
	}
</style>
