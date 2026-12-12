<script lang="ts">
	// The key over a list whose status chips show their glyph alone on a phone (`StatusChip
	// short`, Nathan 2026-12-11): each glyph once, with its word. Phones only; from 480px the
	// chips carry their words and the key is gone. Hidden from screen readers, which hear the
	// word on every chip. DESIGN.md "Icon-only status on phones".
	import StatusChip from './StatusChip.svelte';

	type Tone = 'neutral' | 'info' | 'ok' | 'warn';
	let {
		items
	}: {
		/** The chips the list can show, as you would pass them to `StatusChip`. */
		items: { state?: string; label?: string; tone?: Tone; icon?: string }[];
	} = $props();
</script>

<p class="key" aria-hidden="true">
	{#each items as it (it.state ?? it.label)}
		<StatusChip
			state={it.state}
			label={it.label}
			tone={it.tone}
			icon={it.icon as never}
			variant="text"
		/>
	{/each}
</p>

<style>
	.key {
		display: none;
	}
	@media (max-width: 479.98px) {
		.key {
			display: flex;
			flex-wrap: wrap;
			gap: var(--s-1) var(--s-3);
			margin: 0;
			color: var(--ink2);
		}
	}
</style>
