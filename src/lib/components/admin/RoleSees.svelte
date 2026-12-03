<script lang="ts">
	// "This role sees": two plain lists under a chosen role or team card, before Save. Words come
	// from capability-words.ts; nothing here decides what a role may do. The words always say
	// "Sees" and "Cannot see" beside the lists, never colour alone.
	import type { RolePreview } from '#lib/capability-words.js';

	let { preview, title = 'This role sees' }: { preview: RolePreview; title?: string } = $props();
</script>

<div class="sees" role="group" aria-label={title}>
	<p class="head">{title}</p>
	<p class="line">
		<strong>Sees:</strong>
		{preview.sees.length ? preview.sees.join(', ') : 'nothing extra'}
	</p>
	{#if preview.cannot.length}
		<p class="line"><strong>Cannot see:</strong> {preview.cannot.join(', ')}</p>
	{/if}
</div>

<style>
	.sees {
		display: grid;
		gap: var(--s-1);
		padding: var(--s-3);
		border: 1px solid var(--ln);
		border-radius: var(--r-sm);
		background: var(--sf2);
		min-width: 0;
	}
	.head {
		margin: 0;
		font-weight: var(--w-semi);
		color: var(--ink);
	}
	.line {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		overflow-wrap: anywhere;
	}
	.line strong {
		color: var(--ink);
	}
</style>
