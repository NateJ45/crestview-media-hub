<script lang="ts">
	// The line under a course page's title: a link back up, a dot, then whatever the page adds.
	import type { Snippet } from 'svelte';
	let { href, label, children }: { href: string; label: string; children?: Snippet } = $props();
</script>

<p class="crumb">
	<a {href}>{label}</a>
	{#if children}<span class="dot" aria-hidden="true">·</span><span class="rest">
			{@render children()}
		</span>{/if}
</p>

<style>
	.crumb {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
		color: var(--ink2);
	}
	.rest {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2);
	}
</style>
