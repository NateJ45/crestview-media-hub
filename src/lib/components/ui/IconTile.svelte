<script lang="ts">
	// A small coloured square holding an icon: what a card, row or column is, at a glance.
	// Name it with `sem` (a key in #lib/semantics.ts) or give `icon` and `hue`. Decorative:
	// the word it stands beside always carries the meaning.
	import Icon from '../Icon.svelte';
	import { sem as lookup, type Hue, type SemIcon } from '#lib/semantics.js';

	let {
		sem,
		icon,
		hue,
		size = 'md'
	}: { sem?: string; icon?: SemIcon; hue?: Hue; size?: 'sm' | 'md' | 'lg' } = $props();

	const entry = $derived(lookup(sem ?? 'fallback'));
	const GLYPH = { sm: 15, md: 18, lg: 24 };
</script>

<span class="tile {size}" data-hue={hue ?? entry.hue} aria-hidden="true">
	<Icon name={icon ?? entry.icon} size={GLYPH[size]} stroke={2.1} />
</span>

<style>
	.tile {
		flex: none;
		display: inline-grid;
		place-items: center;
		border-radius: var(--r-sm);
		background: var(--huebg);
		color: var(--hue);
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--hue) 22%, transparent); /* raw-ok: ring in a mixed colour */
	}
	.sm {
		width: 1.625rem;
		height: 1.625rem;
		border-radius: var(--r-xs);
	}
	.md {
		width: 2.25rem;
		height: 2.25rem;
	}
	.lg {
		width: 3rem;
		height: 3rem;
		border-radius: var(--r-btn);
	}
</style>
