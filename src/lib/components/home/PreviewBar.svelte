<script lang="ts">
	// The banner over a previewed home ("Show this home as of", docs/DESIGN.md "Sunday mode").
	// Read only: it only reads, and a way back to the real home.
	import Icon from '../Icon.svelte';
	import { Button } from '../ui/index.js';
	import { previewWords } from '#lib/home/preview.js';

	let { value, refused = false }: { value: string; refused?: boolean } = $props();
</script>

<div class="preview-bar" role="status">
	<Icon name="clock" size={18} stroke={2.3} />
	<p>
		<strong>Preview as of {previewWords(value)}.</strong>
		{refused
			? 'That press was not saved: this is only a preview.'
			: 'Nothing here can be pressed or saved.'}
	</p>
	<Button variant="secondary" size="sm" href="/my">Back to the real home</Button>
</div>

<style>
	.preview-bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--sky-soft, var(--panel));
		color: var(--ink);
		box-shadow: 0 0 0 1px var(--edge);
	}
	p {
		flex: 1 1 16rem;
		margin: 0;
		min-width: 0;
	}
</style>
