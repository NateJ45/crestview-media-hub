<script lang="ts">
	// One stroke icon per kind of gear, in the same weight as Icon.svelte. Decorative: the
	// item's name or the kind's words always sit beside it.
	import type { GearKind } from '#lib/gear.js';

	let { kind, size = 24 }: { kind: GearKind; size?: number } = $props();

	const PATHS: Record<GearKind, string> = {
		desk: 'M6 3v18M12 3v18M18 3v18M3.5 8h5M9.5 15h5M15.5 10h5',
		mic: 'M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7',
		speaker: 'M6 3h12v18H6zM12 17.5a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM12 7.4v.1',
		camera: 'M3 7h11a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H3zM15 10.5l6-3v9l-6-3',
		computer: 'M5 5h14v10H5zM2.5 19h19',
		switcher: 'M3 5h18v14H3zM7 9h2M11 9h2M15 9h2M7 15h2M11 15h2M15 15h2',
		screen: 'M3 4h18v12H3zM12 16v4M8 20h8',
		cable: 'M7 3v4M11 3v4M5.5 7h7v4a3.5 3.5 0 0 1-7 0zM9 14.5V17a3.5 3.5 0 0 0 7 0V9a3 3 0 0 1 3-3',
		stream:
			'M12 13.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.5 5.5a9.2 9.2 0 0 0 0 13M18.5 5.5a9.2 9.2 0 0 1 0 13',
		light:
			'M9 17h6M10 20h4M12 3a6 6 0 0 1 3.5 10.9c-.6.5-.9 1.1-.9 1.9v1.2H9.400v-1.200c0-.8-.3-1.400-.9-1.900A6 6 0 0 1 12 3z',
		other: 'M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9'
	};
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
	<path d={PATHS[kind] ?? PATHS.other} />
</svg>
