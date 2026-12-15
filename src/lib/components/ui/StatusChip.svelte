<script lang="ts">
	// One status chip: a small glyph and a word, for "Confirmed", "Not yet", "Saved", "Draft".
	// The glyph, hue and default word come from `semantics.ts` (`state-*` keys); a word with no
	// key takes a `label` and a `tone`. The word always carries the meaning: the glyph is
	// decoration (aria-hidden) and the colour is extra. Red only for `state-cant`.
	// `short` (Nathan, 2026-12-11): on a phone, in a long list where the word would push rows onto a
	// second line, the chip shows its glyph alone. The word stays for screen readers and as the
	// tooltip, and the list carries a `StatusKey` above it. Only with a glyph; DESIGN.md "Icon-only
	// status on phones".
	import type { ComponentProps, Snippet } from 'svelte';
	import Icon from '../Icon.svelte';
	import { changed } from '#lib/motion.js';
	import { sem, type Hue } from '#lib/semantics.js';

	type IconName = ComponentProps<typeof Icon>['name'];
	type Tone = 'neutral' | 'info' | 'ok' | 'warn';

	let {
		state,
		label,
		tone = 'neutral',
		icon,
		variant = 'chip',
		detail,
		short = false,
		children
	}: {
		/** A `state-*` key from `semantics.ts`. */
		state?: string;
		/** Overrides the key's default word; may stand alone with a `tone`. */
		label?: string;
		/** For words with no key. A key's own hue wins. */
		tone?: Tone;
		/** Glyph override. */
		icon?: IconName;
		/** `chip` (pill), `text` (no pill, the quiet cell form), `dashed` (dashed outline, no fill). */
		variant?: 'chip' | 'text' | 'dashed';
		/** A second small line under the word. */
		detail?: string;
		/** Glyph alone under 480px, the word kept for screen readers and the tooltip. `'always'`: at
		 *  every width (a dense list that carries a `StatusKey`, the service page's seats). */
		short?: boolean | 'always';
		/** Words as markup; wins over `label` and the key's word. */
		children?: Snippet;
	} = $props();

	const TONE_HUE: Record<Tone, Hue> = { neutral: 'neutral', info: 'blue', ok: 'ok', warn: 'warn' };

	const s = $derived(state ? sem(state) : undefined);
	const hue = $derived(s ? s.hue : TONE_HUE[tone]);
	const glyph = $derived((icon ?? s?.icon) as IconName | undefined);
	const word = $derived(label ?? s?.label ?? '');
	const bad = $derived(s?.bad === true);
	const outline = $derived(s?.outline === true);
	const waiting = $derived(s?.waiting === true);
</script>

<span
	class="sc {variant}"
	class:bad
	class:outline
	class:waiting
	class:detailed={!!detail}
	class:short={!!short && !!glyph && !detail}
	class:always={short === 'always'}
	title={short && glyph && !detail ? word || undefined : undefined}
	data-hue={hue}
	data-state={state}
	use:changed
>
	{#if glyph}<span class="gl" aria-hidden="true">
			<Icon name={glyph} size={variant === 'text' ? 18 : 16} stroke={2.4} />
		</span>{/if}
	<span class="words">
		<span class="w">
			{#if children}{@render children()}{:else}{word}{/if}
		</span>{#if detail}<span class="detail">{detail}</span>{/if}
	</span>
</span>

<style>
	.sc {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1h);
		min-width: 0;
		max-width: 100%;
		vertical-align: middle;
		color: var(--hue);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		line-height: var(--lh-head);
		transition:
			background-color var(--dur-swap) var(--press),
			color var(--dur-swap) var(--press);
	}
	/* 24px tall (28 in Large): `--chip-status`. */
	.chip,
	.dashed {
		min-height: var(--chip-status);
		padding: 0 var(--s-2h);
		border-radius: var(--r-pill);
		white-space: nowrap; /* a table cell never breaks "Live" into "Liv" and "e" */
	}
	.chip {
		background: var(--huebg);
	}
	.chip.outline {
		background: none;
		box-shadow: var(--ring-firm);
		color: var(--ink2);
	}
	.dashed {
		background: none;
		border: 1px dashed var(--ln2); /* raw-ok: a one pixel dashed edge, no border-width token */
	}
	/* "Not yet" (`waiting`): a 2px dashed edge in the text's own ink, so at 375px it reads apart
	   from a filled chip and from the faint ring of "Off" or "Archived". Neutral, never red. */
	.chip.waiting {
		box-shadow: none;
		border: var(--ring-w-2) dashed currentColor;
		color: var(--ink);
	}
	.text.waiting {
		color: var(--ink);
	}
	.chip.bad {
		background: var(--badbg);
		color: var(--badink);
	}
	.text {
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
	}
	.text.outline {
		color: var(--ink2);
	}
	.text.bad,
	.dashed.bad {
		color: var(--badink);
	}
	.detailed {
		align-items: flex-start;
	}
	.detailed.chip,
	.detailed.dashed {
		border-radius: var(--r-lg);
	}
	.gl {
		display: inline-flex;
		flex: none;
	}
	.words {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.w {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.detail {
		color: var(--ink2);
		font-weight: var(--w-medium);
		overflow-wrap: anywhere;
	}
	/* Icon-only on a phone (`short`), or at every width (`always`): the word leaves the line but
	   not the page. */
	@media (max-width: 479.98px) {
		.short {
			gap: 0;
		}
		.short.chip,
		.short.dashed {
			padding-inline: var(--s-1h);
		}
		.short .words {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
	}
	.short.always {
		gap: 0;
	}
	.short.always .words {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
</style>
