<script lang="ts">
	// One tile of the console (docs/DESIGN.md "Cue grid and station tiles"): a navy face with a
	// fixed corner row (selected tick or tag on the left, a cue marker or lamp on the right), a
	// stripe of the section's colour along its top, the title or person centred and large, and a
	// label bar of one fixed height along the bottom with an icon, a number and a word on one
	// line. Every tile has the same anatomy, so rows stay level. The order page's cue grid, This
	// Sunday's station boards and its schedule strip all use it. Colour is always beside an icon
	// and a word; a lamp is a shape plus a word.
	//
	// `as="button"` makes a selectable tile (aria-pressed, a ring, "Selected" for screen readers);
	// `as="a"` a link; `as="div"` a plain station. It fills the cell it sits in.
	import type { Snippet } from 'svelte';
	import Icon from '../Icon.svelte';
	import { rise } from '#lib/motion.js';
	import type { IconName } from '#lib/cue-grid.js';

	let {
		color,
		icon,
		picture,
		label,
		num,
		group,
		selected = false,
		past = false,
		mark,
		tag,
		tagIcon,
		tagColor,
		tagCompact = false,
		lamp,
		lampState = 'notyet',
		lampTour,
		as = 'div',
		href,
		id,
		tabindex,
		you = false,
		lit = false,
		reserve = true,
		dense = false,
		ariaLabel,
		onclick,
		onkeydown,
		dataIndex,
		children
	}: {
		/** The bar's colour as a CSS value: `var(--k-song)`, `var(--sound)`. Ink on it is `--kink`. */
		color: string;
		icon: IconName;
		/** What this item is, drawn large and faded behind the title (`itemIcon`), so a glance
		 *  tells a video from communion. Decoration only: the title and the bar's word say it. */
		picture?: IconName;
		/** The bar's word: Music, Sound... */
		label: string;
		/** The cue number, on a cue tile. */
		num?: number;
		/** The section's colour as a CSS value: a stripe along the top of the face. */
		group?: string;
		selected?: boolean;
		/** Live run: this item is already done. Quieter, with the word "Done". */
		past?: boolean;
		/** Live Sunday: this item is on, or it is next. A word, an icon and an outline (solid for
		 *  on, dashed for next), so it never rests on colour. */
		mark?: 'now' | 'next';
		/** A tag: a pill top left ("Yours"), or with `tagCompact` an icon circle top right (a cue). */
		tag?: string;
		tagIcon?: IconName;
		tagColor?: string;
		tagCompact?: boolean;
		/** A lamp word top right (Confirmed, Not yet, Needed) with its state. */
		lamp?: string;
		lampState?: 'confirmed' | 'needed' | 'notyet' | 'here' | 'done';
		/** A `data-tour` key on the lamp (#lib/tours). */
		lampTour?: string;
		as?: 'button' | 'a' | 'div';
		href?: string;
		id?: string;
		tabindex?: number;
		/** This is the viewer's own tile: outlined. */
		you?: boolean;
		/** The lamp just changed because the rota did: it glows once. */
		lit?: boolean;
		/** Keep the corner row even when it is empty, so tiles in a grid share one anatomy. */
		reserve?: boolean;
		/** A short tile (the cue grid in a short window): the corner marks sit on the label bar and
		 *  the bar's word is for screen readers only, so the face is all title. */
		dense?: boolean;
		/** The accessible name when the visible text is not the whole story (a long title). */
		ariaLabel?: string;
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
	class:now={mark === 'now'}
	class:upnext={mark === 'next'}
	class:past={past && !mark}
	class:you
	class:lit
	class:dense
	class:sweep={as !== 'div'}
	{id}
	{href}
	{tabindex}
	type={as === 'button' ? 'button' : undefined}
	aria-pressed={as === 'button' ? selected : undefined}
	aria-label={ariaLabel}
	{onclick}
	{onkeydown}
	data-i={dataIndex}
	style:--bar={color}
	style:--group={group ?? 'transparent'}
	style:--tagc={tagColor ?? 'var(--bar)'}
	style:--sweep-c={color}
>
	<span class="face">
		{#if reserve}
			<span class="corner">
				<span class="cl">
					{#if mark}
						<span class="onmark {mark}" in:rise={{ duration: 160, y: 4 }}>
							<Icon
								name={mark === 'now' ? 'play' : 'arrow-right'}
								size={14}
								stroke={2.8}
							/>{mark === 'now' ? 'Now' : 'Next'}
						</span>
						{#if selected}<span class="visually-hidden">Selected. </span>{/if}
					{:else if past}
						<span class="onmark done">
							<Icon name="check" size={14} stroke={2.8} />Done
						</span>
						{#if selected}<span class="visually-hidden">Selected. </span>{/if}
					{:else if selected && as === 'button'}
						<span class="pick" aria-hidden="true">
							<Icon name="check" size={14} stroke={3.2} />
						</span>
						<span class="visually-hidden">Selected. </span>
					{:else if tag && !tagCompact}
						<span class="tag">
							{#if tagIcon}<Icon name={tagIcon} size={14} stroke={2.4} />{/if}<span class="tt">
								{tag}
							</span>
						</span>
					{/if}
				</span>
				<span class="cr">
					{#if lamp}
						{#key lamp}
							<span
								class="lamp"
								data-state={lampState}
								data-tour={lampTour}
								in:rise={{ duration: 160, y: 4 }}
							>
								<i class="bulb" aria-hidden="true"></i>{lamp}
							</span>
						{/key}
					{:else if tag && tagCompact}
						<span class="mark" title={tag}>
							{#if tagIcon}<Icon name={tagIcon} size={14} stroke={2.4} />{/if}
							<span class="visually-hidden">{tag}</span>
						</span>
					{/if}
				</span>
			</span>
		{/if}
		{#if picture}
			<span class="pic" aria-hidden="true"><Icon name={picture} size={96} stroke={1.6} /></span>
		{/if}
		<span class="inner">{@render children()}</span>
	</span>
	<span class="bar" data-bar>
		<Icon name={icon} size={18} stroke={2.2} />
		{#if num !== undefined}<span class="n">{num}</span>{/if}
		<span class="word">{label}</span>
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
		border-radius: var(--r-sm);
		background: var(--face);
		color: var(--faceink);
		font: inherit;
		text-align: center;
		text-decoration: none;
		cursor: default;
		overflow: hidden;
		isolation: isolate;
		box-shadow: inset 0 0 0 1px var(--side-line); /* raw-ok: ring in the --side-line colour */
		transition:
			transform var(--dur-1) var(--ease-out),
			box-shadow var(--dur-2) var(--ease-out),
			outline-color var(--dur-2) var(--ease-out);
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
	/* Selected or yours: an outline outside the tile (the page's accent, so it reads in both
	   themes) and a two-band ring inside. Focus is a separate outline further out. */
	.sel,
	.you {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.tile:focus-visible,
	.sel:focus-visible,
	.you:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 5px;
	}
	/* Live Sunday: on now is a heavy solid outline and a filled pill, next a dashed one. */
	.tile.now {
		outline: 3px solid var(--acc);
		outline-offset: 0;
		box-shadow: /* raw-ok: layered ring and drop shadow with no matching token */
			inset 0 0 0 1px var(--side-line),
			var(--elev-lifted);
		transform: translateY(-2px);
	}
	/* While the live marker glides in (glideMark in #lib/motion), the ring is the outline. */
	.tile.now:global([data-gliding]) {
		outline-color: transparent;
	}
	/* Done: the same tile, calmer. Text keeps its ink (contrast holds); the colour washes go. */
	.tile.past .face {
		background: var(--face);
		box-shadow: inset 0 4px 0 color-mix(in srgb, var(--group) 40%, var(--face)); /* raw-ok: stripe in a mixed colour */
	}
	.tile.past .bar {
		background: var(--face);
		box-shadow: inset 0 3px 0 color-mix(in srgb, var(--bar) 35%, var(--face)); /* raw-ok: stripe in a mixed colour */
	}
	.tile.past .bar :global(svg) {
		color: var(--faceink);
	}
	.onmark.done {
		color: var(--faceink);
		opacity: 0.85;
	}
	.inner :global(.t-title) {
		hyphens: manual;
	}
	.tile.upnext {
		outline: 3px dashed var(--acc);
		outline-offset: 1px;
	}
	.onmark {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		padding: 0 var(--s-2) 0 var(--s-1h);
		border-radius: var(--r-pill);
		white-space: nowrap;
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		line-height: var(--lh-body);
	}
	.onmark.now {
		background: var(--faceink);
		color: var(--face);
	}
	.onmark.next {
		box-shadow: inset 0 0 0 2px var(--faceink); /* raw-ok: ring in the --faceink colour */
		color: var(--faceink);
	}
	.ring {
		position: absolute;
		inset: 0;
		border-radius: inherit;
		pointer-events: none;
		box-shadow: /* raw-ok: layered ring and drop shadow with no matching token */
			inset 0 0 0 3px var(--bar),
			inset 0 0 0 6px var(--faceink);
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
		min-height: 0;
		display: flex;
		flex-direction: column;
		gap: 0;
		overflow: hidden;
		padding: var(--s-2) var(--s-1h) var(--s-2);
		/* The bar's colour washes the navy a little, so each tile has its own identity; the
		   section's colour is the stripe along the top. */
		background: color-mix(in srgb, var(--bar) 20%, var(--face));
		box-shadow: inset 0 4px 0 var(--group);
	}
	.corner {
		container-type: inline-size;
		flex: none;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-1);
		height: 1.5rem;
		margin-top: var(--s-1);
	}
	/* Dense: the corner row moves onto the right of the label bar; the bar keeps its icon and
	   number and its word goes to screen readers (the tile's label and the inspector say it). */
	.tile.dense .face {
		position: static;
	}
	.tile.dense .corner {
		position: absolute;
		right: var(--s-1h);
		bottom: var(--s-1);
		z-index: 1;
		container-type: normal;
		max-width: calc(100% - 4.25rem);
		margin: 0;
		overflow: hidden;
	}
	.tile.dense .cl,
	.tile.dense .cr {
		min-width: 0;
	}
	.tile.dense .bar {
		padding: 0 var(--s-2);
	}
	.tile.dense .word {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	.cl,
	.cr {
		display: flex;
		align-items: center;
		min-width: 1.5rem;
	}
	/* The faded picture: large, cropped by the bottom right corner of the face, under the title.
	   Low enough that the title keeps its contrast; the bar's hue lifted towards the ink. */
	.pic {
		position: absolute;
		right: -10%;
		bottom: -12%;
		z-index: 0;
		width: min(62%, 8.5rem);
		aspect-ratio: 1;
		color: color-mix(in srgb, var(--bar) 45%, var(--faceink));
		opacity: 0.16;
		pointer-events: none;
		transition: opacity var(--dur-2) var(--ease-out);
	}
	.pic :global(svg) {
		width: 100%;
		height: 100%;
	}
	button.tile:hover .pic,
	a.tile:hover .pic,
	.sel .pic {
		opacity: 0.24;
	}
	.tile.dense .pic {
		width: min(40%, 4.5rem);
		top: -8%;
		bottom: auto;
	}
	.tile.past .pic {
		opacity: 0.08;
	}
	.corner,
	.inner {
		position: relative;
		z-index: 1;
	}
	.inner {
		flex: 1;
		min-height: 0;
		display: grid;
		align-content: center;
		justify-items: center;
		gap: var(--s-1);
		max-width: 100%;
		min-width: 0;
		overflow: hidden;
	}
	.tag,
	.lamp,
	.pick,
	.mark {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1h);
		white-space: nowrap;
		font-size: var(--t-xs);
		font-weight: var(--w-bold);
		line-height: var(--lh-body);
	}
	/* A narrow tile (a phone, two across) cannot hold the tag and the lamp word side by side: the
	   tag keeps its icon and its word moves to screen readers, so nothing overlaps the name. */
	@container (max-width: 11rem) {
		.tag .tt {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}
		.corner .tag {
			padding: 0 var(--s-1h);
		}
	}
	.tag {
		padding: 0 var(--s-2) 0 var(--s-1h);
		border-radius: var(--r-pill);
		background: var(--kink);
		color: var(--bar);
	}
	.lamp {
		padding: 0 var(--s-2) 0 var(--s-1h);
		border-radius: var(--r-pill);
		background: var(--sf);
		color: var(--ink2);
	}
	.pick,
	.mark {
		justify-content: center;
		width: 1.5rem;
		height: 1.5rem;
		border-radius: 50%;
	}
	.pick {
		background: var(--faceink);
		color: var(--face);
	}
	.mark {
		background: var(--tagc);
		color: var(--kink);
		box-shadow: /* raw-ok: layered ring and drop shadow with no matching token */
			0 0 0 2px var(--face),
			0 0 0 3px var(--kink);
	}
	.bulb {
		width: 10px;
		height: 10px;
		border-radius: var(--r-hair);
		flex: none;
		box-shadow: inset 0 0 0 2px var(--ink3); /* raw-ok: ring in the --ink3 colour */
	}
	.lamp[data-state='confirmed'] {
		color: var(--ok);
	}
	.lamp[data-state='confirmed'] .bulb {
		background: var(--ok);
		box-shadow: none;
	}
	/* Pre-flight "Here" is half lit; a finished station is a quiet solid square. */
	.lamp[data-state='here'] {
		color: var(--acc);
	}
	.lamp[data-state='here'] .bulb {
		background: linear-gradient(90deg, var(--acc) 50%, transparent 50%);
		box-shadow: var(--ring-acc);
	}
	.lamp[data-state='done'] .bulb {
		background: var(--ink3);
		box-shadow: none;
	}
	.lamp[data-state='needed'] {
		color: var(--warn);
	}
	.lamp[data-state='needed'] .bulb {
		background: var(--warn);
		box-shadow: none;
	}
	/* One height for every bar: icon, number and word on a single line. */
	.bar {
		flex: none;
		display: flex;
		align-items: center;
		gap: var(--s-2);
		height: 2rem;
		padding: 0 var(--s-3);
		overflow: hidden;
		/* A quiet footer: a tint of the kind colour with a line of it on top; the icon carries the
		   hue and the kind word stays in plain ink. */
		background: color-mix(in srgb, var(--bar) 26%, var(--face));
		box-shadow: inset 0 3px 0 var(--bar);
		color: var(--faceink);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		text-align: left;
		white-space: nowrap;
	}
	.bar :global(svg) {
		flex: none;
		color: color-mix(in srgb, var(--bar) 55%, var(--faceink));
	}
	.n {
		font-family: var(--font-num);
		font-variant-numeric: tabular-nums lining-nums;
	}
	.word {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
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
		.pic {
			transition: opacity var(--dur-1) linear;
		}
	}
	@media (prefers-reduced-motion: no-preference) {
		.lit .bulb {
			animation: glow var(--dur-count) var(--ease-out) 1;
		}
	}
	@keyframes glow {
		35% {
			box-shadow: 0 0 0 6px color-mix(in srgb, currentColor 30%, transparent); /* raw-ok: ring in a mixed colour */
		}
	}
</style>
