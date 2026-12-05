<script lang="ts">
	// Draws classified prayer-book blocks (src/lib/faith/liturgy.ts) as book typography in Geist
	// (DESIGN.md "Prayer reader"): rubrics a step smaller in --ink2 beside a season rule, speakers as small capitals
	// hanging in the margin from 720px, the people's part in semibold, verses in two halves with
	// the second indented, psalm titles with a large numeral and a tracked Latin incipit. Every
	// word is drawn as text, never {@html}; the book's asterisk stays as a quiet mark.
	import {
		anchorOf,
		isDoxology,
		splitAmen,
		splitCite,
		type LiturgyBlock
	} from '#lib/faith/liturgy.js';

	let {
		blocks,
		prefix = '',
		psalm = null,
		flush = false
	}: {
		/** No hanging margin (clean prose on the faith page): speakers stay over their line. */
		flush?: boolean;
		blocks: readonly LiturgyBlock[];
		/** Keeps anchor ids unique on the page. */
		prefix?: string;
		/** A psalm's own heading (from the Psalter), drawn like a psalm title line. */
		psalm?: { n: number | string; incipit: string } | null;
	} = $props();

	const endsAmen = (line: string) => splitAmen(line)[1] !== '';
	// Lines set as lines (a canticle, the Lord's Prayer in short lines): a wrap hangs under them.
	const isPoem = (lines: readonly string[]) =>
		lines.length >= 3 && lines.reduce((n, l) => n + l.length, 0) / lines.length < 48;
</script>

{#snippet words(text: string)}
	{@const [body, cite] = splitCite(text)}
	{@const [said, amen] = splitAmen(body)}
	{said}{#if amen}{said ? ' ' : ''}<span class="amen">{amen}</span>{/if}{#if cite}{' '}<span
			class="cite-inline"
		>
			{cite}
		</span>{/if}
{/snippet}

{#snippet psalmHead(n: number | string, incipit: string, id: string | null)}
	<header class="psalm" {id}>
		<span class="psalm-word">Psalm</span>
		<span class="psalm-n">{n}</span>
		{#if incipit}<span class="incipit">{incipit}</span>{/if}
	</header>
{/snippet}

<div class="liturgy" class:hang={!flush}>
	{#if psalm}
		{@render psalmHead(psalm.n, psalm.incipit, `${prefix}psalm-${psalm.n}`)}
	{/if}
	{#each blocks as b, i (i)}
		{#if b.kind === 'rubric'}
			<p class="rubric">{b.text}</p>
		{:else if b.kind === 'label'}
			<p class="label" class:response={b.response}><span class="who">{b.who}</span></p>
		{:else if b.kind === 'speaker'}
			<p class="speaker" class:response={b.response}>
				<span class="who">{b.who}</span>
				<span class="said">
					{#if b.text}{@render words(b.text)}{/if}
				</span>
			</p>
		{:else if b.kind === 'psalm'}
			{@render psalmHead(b.n, b.incipit, anchorOf(b, prefix))}
		{:else if b.kind === 'section'}
			<h4 class="section">{b.text}</h4>
		{:else if b.kind === 'title'}
			<h3 class="title" id={anchorOf(b, prefix)}>{b.text}</h3>
		{:else if b.kind === 'cite'}
			<p class="cite">{b.text}</p>
		{:else if b.kind === 'verse'}
			<p class="verse" class:doxology={isDoxology(b.a)}>
				<span class="half a">{b.a}<span class="star" aria-hidden="true">*</span></span>
				<span class="half b">{@render words(b.b)}</span>
			</p>
		{:else}
			<p class="para" class:doxology={isDoxology(b.lines[0] ?? '')} class:poem={isPoem(b.lines)}>
				{#each b.lines as line, j (j)}
					<span class="line" class:closes={endsAmen(line) && j < b.lines.length - 1}>
						{@render words(line)}
					</span>
				{/each}
			</p>
		{/if}
	{/each}
</div>

<style>
	.liturgy {
		min-width: 0;
		color: var(--ink);
		font-size: var(--t-prayer);
		line-height: var(--lh-prayer);
	}
	p,
	h3,
	h4 {
		margin: 0;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.liturgy > * + * {
		margin-top: var(--prayer-gap);
	}

	/* Running text and its lines: a long wrapped line hangs, so short lines read as lines. */
	.para {
		text-wrap: pretty;
	}
	.line {
		display: block;
	}
	.poem .line {
		padding-inline-start: var(--s-6);
		text-indent: calc(-1 * var(--s-6));
	}
	.line.closes {
		margin-bottom: var(--prayer-gap);
	}
	.amen {
		font-weight: var(--w-semi);
	}
	.cite-inline {
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
		letter-spacing: var(--track-caps);
		white-space: nowrap;
		margin-inline-start: var(--s-1);
	}

	/* Rubrics: never said aloud, so secondary: medium weight in --ink2 (AA in both themes) beside
	   a quiet rule in the season's colour, a step smaller than the prayer (--t-rubric). */
	.rubric {
		max-width: 36em; /* raw-ok: a rubric's own measure, relative to its size */
		padding-inline-start: var(--s-3);
		border-inline-start: 2px solid var(--season-mark); /* raw-ok: the rule's width */
		color: var(--ink2);
		font-size: var(--t-rubric);
		font-weight: var(--w-medium);
		line-height: var(--lh-body);
		text-wrap: pretty;
	}
	.rubric + :not(.rubric) {
		margin-top: var(--s-3);
	}
	.rubric + .rubric {
		margin-top: var(--s-2);
	}

	/* Speakers: small capitals over the line on a phone, hanging in the margin from 720px. */
	.speaker,
	.label {
		position: relative;
	}
	.who {
		display: block;
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		line-height: var(--lh-snug);
		text-transform: uppercase;
	}
	.label .who {
		color: var(--season-ink);
	}
	.speaker + .speaker {
		margin-top: var(--prayer-gap-tight);
	}
	.response .said {
		font-weight: var(--w-semi);
	}
	@media (min-width: 720px) {
		.hang {
			padding-inline-start: var(--read-gutter);
		}
		.hang .who {
			position: absolute;
			inset-inline-start: calc(-1 * var(--read-gutter));
			width: calc(var(--read-gutter) - var(--s-5));
			text-align: end;
			/* centred on the first line of the words beside it */
			top: calc((var(--t-prayer) * var(--lh-prayer) - var(--t-xs) * var(--lh-snug)) / 2);
		}
		.hang .label {
			height: 0;
		}
		.hang .label + * {
			margin-top: 0;
		}
	}

	/* Verses: the first half, then the second indented, the book's asterisk kept faint. */
	.verse {
		display: grid;
		text-wrap: pretty;
	}
	.liturgy > .verse + .verse {
		margin-top: var(--prayer-gap-tight);
	}
	.half {
		padding-inline-start: var(--s-6);
		text-indent: calc(-1 * var(--s-6));
	}
	.half.b {
		padding-inline-start: var(--s-12);
		text-indent: calc(-1 * var(--s-4));
	}
	.star {
		margin-inline-start: var(--s-1);
		color: var(--season-mark);
	}
	.doxology {
		color: var(--ink);
		padding-block: var(--s-1);
	}
	.doxology .half.a,
	.para.doxology {
		font-weight: var(--w-medium);
	}

	/* A psalm's title: the word, a large light numeral and the Latin incipit, tracked. */
	.psalm {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		column-gap: var(--s-3);
		row-gap: var(--s-1);
		padding-top: var(--s-4);
		border-top: 1px solid var(--ln);
		scroll-margin-top: var(--s-6);
	}
	.liturgy > .psalm {
		margin-top: var(--s-10);
	}
	.liturgy > .psalm:first-child {
		margin-top: 0;
	}
	.psalm + * {
		margin-top: var(--s-5);
	}
	.psalm-word {
		color: var(--season-ink);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
	.psalm-n {
		color: var(--ink);
		font-size: var(--t-2xl);
		font-weight: var(--w-regular);
		letter-spacing: var(--track-tight);
		line-height: var(--lh-tight);
		font-variant-numeric: lining-nums;
	}
	.incipit {
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}

	.title {
		margin-top: var(--s-10);
		color: var(--ink);
		font-size: var(--t-lg);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-head);
		line-height: var(--lh-head);
		scroll-margin-top: var(--s-6);
	}
	.liturgy > .title:first-child {
		margin-top: 0;
	}
	.title + * {
		margin-top: var(--s-2);
	}
	.section {
		margin-top: var(--s-6);
		color: var(--season-ink);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
	}
	.cite {
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
		letter-spacing: var(--track-caps);
	}
	* + .cite {
		margin-top: var(--s-1);
	}
</style>
