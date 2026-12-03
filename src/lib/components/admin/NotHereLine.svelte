<script lang="ts">
	// The grey line that says what is deliberately not on a screen ("Phone numbers stay in the
	// Sheet."). Plain text, quiet, never a warning.
	let { children }: { children: import('svelte').Snippet } = $props();
</script>

<p class="line">{@render children()}</p>

<style>
	.line {
		margin: var(--s-3) 0 0;
		font-size: var(--t-sm);
		color: var(--ink3);
	}
</style>
