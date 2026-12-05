<script lang="ts">
	// One stroke icon per kind of gear, in the same weight as Icon.svelte. Decorative: the
	// item's name or the kind's words always sit beside it.
	import type { GearKind } from '#lib/gear.js';
	import { GEAR_ICON_PATHS } from '#lib/gear-icons.js';

	let { kind, size = 24 }: { kind: GearKind; size?: number } = $props();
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
	<path d={GEAR_ICON_PATHS[kind] ?? GEAR_ICON_PATHS.other} />
</svg>
