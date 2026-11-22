<script lang="ts">
	// Block copy with inline formatting ([text](href), *em*, **strong**), drawn as Svelte
	// elements from the parsed tokens (src/lib/blocks/inline.ts). Never {@html}. Links that
	// leave the hub open in a new tab. Scoped styles on the parent reach these with :global.
	import { parseInline, type InlineNode } from '#lib/blocks/inline.js';

	let { text }: { text: string } = $props();
	const nodes = $derived(parseInline(text));
</script>

<!-- One line on purpose: no whitespace may creep in between the words and the tags. -->
<!-- prettier-ignore -->
{#snippet run(list: InlineNode[])}{#each list as n, i (i)}{#if n.kind === 'text'}{n.text}{:else if n.kind === 'link'}<a href={n.href} target={n.external ? '_blank' : undefined} rel={n.external ? 'noopener' : undefined}>{@render run(n.children)}</a>{:else if n.kind === 'strong'}<strong>{@render run(n.children)}</strong>{:else}<em>{@render run(n.children)}</em>{/if}{/each}{/snippet}

{@render run(nodes)}
