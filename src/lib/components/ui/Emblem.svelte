<script lang="ts">
	// The drawn avatar emblems: simple original shapes in the current colour. Decorative.
	import type { EmblemId } from '#lib/profiles.js';

	let { id }: { id: EmblemId } = $props();
</script>

<svg viewBox="0 0 40 40" width="100%" height="100%" aria-hidden="true" focusable="false">
	{#if id === 'rings'}
		<g fill="none" stroke="currentColor" stroke-width="3">
			<circle cx="16" cy="20" r="8.5" />
			<circle cx="24" cy="20" r="8.5" />
		</g>
	{:else if id === 'peaks'}
		<path d="M7 29 17 13l6 9 4-5 6 12z" fill="currentColor" />
	{:else if id === 'wave'}
		<g fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round">
			<path d="M8 16q4-5 8 0t8 0 8 0" />
			<path d="M8 25q4-5 8 0t8 0 8 0" />
		</g>
	{:else if id === 'blocks'}
		<g fill="currentColor">
			<rect x="9" y="9" width="10" height="10" rx="2" />
			<rect x="21" y="9" width="10" height="10" rx="5" />
			<rect x="9" y="21" width="10" height="10" rx="5" />
			<rect x="21" y="21" width="10" height="10" rx="2" />
		</g>
	{:else if id === 'orbit'}
		<ellipse
			cx="20"
			cy="20"
			rx="13"
			ry="6.5"
			transform="rotate(-28 20 20)"
			fill="none"
			stroke="currentColor"
			stroke-width="2.6"
		/>
		<circle cx="20" cy="20" r="5" fill="currentColor" />
	{:else}
		<path d="M20 8 31 30H9z" fill="none" stroke="currentColor" stroke-width="3" />
		<path d="M20 8v22" stroke="currentColor" stroke-width="3" />
	{/if}
</svg>
