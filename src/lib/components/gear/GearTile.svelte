<script lang="ts">
	// The kind's icon on a square tint of its job's colour. Decorative.
	import type { GearJob, GearKind } from '#lib/gear.js';
	import GearIcon from './GearIcon.svelte';

	let { kind, job, size = 48 }: { kind: GearKind; job: GearJob | ''; size?: number } = $props();
</script>

<span
	class="tile"
	style:width="{size}px"
	style:height="{size}px"
	style:background={job ? `var(--${job}bg)` : 'var(--sf2)'}
	style:color={job ? `var(--${job})` : 'var(--ink2)'}
>
	<GearIcon {kind} size={Math.round(size * 0.55)} />
</span>

<style>
	.tile {
		flex: none;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		border-radius: var(--r-sm);
	}
</style>
