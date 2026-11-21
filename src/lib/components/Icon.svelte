<script lang="ts">
	// Inline stroke icons, one weight, decorative (labels always sit beside them).
	type Name = 'home' | 'jobs' | 'route' | 'plus' | 'chevron' | 'camera' | 'play';
	let { name, size = 22 }: { name: Name; size?: number } = $props();
</script>

<svg
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="2"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	{#if name === 'home'}
		<path d="M3 11l9-7 9 7" /><path d="M5 10v10h14V10" /><path d="M10 20v-6h4v6" />
	{:else if name === 'jobs'}
		<path d="M6 4v3M6 10v10M12 4v9M12 16v4M18 4v5M18 12v8" /><path
			d="M4 8.5h4M10 14.5h4M16 10.5h4"
		/>
	{:else if name === 'route'}
		<circle cx="6" cy="19" r="2" /><circle cx="18" cy="5" r="2" /><path
			d="M8 19h8a3 3 0 0 0 0-6H8a3 3 0 0 1 0-6h8"
		/>
	{:else if name === 'plus'}
		<circle cx="12" cy="12" r="9" /><path d="M12 8v8M8 12h8" />
	{:else if name === 'chevron'}
		<path d="M9 6l6 6-6 6" />
	{:else if name === 'camera'}
		<path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" />
	{:else if name === 'play'}
		<rect x="3" y="5" width="18" height="14" rx="2" /><path d="M10 9.5v5l4-2.5z" />
	{/if}
</svg>
