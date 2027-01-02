<script lang="ts">
	// A plain string with its glossary terms marked (DESIGN.md "Glossary terms"), for text that
	// is not a parsed body: a help card step, a short note. With `text` it marks that string's
	// own first uses. For several strings on one screen, work out the pieces once with
	// `markTexts` (#lib/glossary.js) so a term is marked only at its first use, and pass each
	// string's `pieces`. Never inside another button or a label: the term is a button itself.
	// Pieces from `markLinkTexts` (#lib/hub-places.js) may also carry a hub place: drawn as a link.
	import { page } from '$app/state';
	import Term from './Term.svelte';
	import { splitTerms, termMatcher, type GlossaryTerm } from '#lib/glossary-match.js';
	import type { LinkPiece } from '#lib/hub-places.js';

	let { text = '', pieces }: { text?: string; pieces?: LinkPiece[] } = $props();

	const terms = $derived((page.data as { terms?: GlossaryTerm[] }).terms ?? []);
	const shown: LinkPiece[] = $derived(
		pieces ?? (terms.length ? splitTerms(text, termMatcher(terms), new Set()) : [{ text }])
	);
</script>

{#each shown as p, i (i)}{#if p.place}<a href={p.place.path}>{p.text}</a>{:else if p.term}<Term
			term={p.term}
			text={p.text}
		/>{:else}{p.text}{/if}{/each}
