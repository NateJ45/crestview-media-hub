<script lang="ts">
	// A labelled stand-in for a photo that has not been chosen yet. `tone` tints it
	// with a job colour; without one it uses the neutral placeholder colours.
	import { placeholderAlt } from '#lib/content/jobs.js';
	import type { JobKey } from '#lib/content/hub.js';
	import Icon from './Icon.svelte';

	let { label, tone, height }: { label: string; tone?: JobKey; height?: string } = $props();
</script>

<div
	class="ph"
	role="img"
	aria-label={placeholderAlt(label)}
	style:height
	style:border-color={tone ? `var(--${tone})` : undefined}
	style:background={tone ? `var(--${tone}bg)` : undefined}
>
	<span class="chip"><Icon name="camera" size={18} />{label}</span>
</div>

<style>
	.ph {
		position: relative;
		width: 100%;
		height: 100%;
		border-radius: 18px;
		border: 2px dashed var(--phln);
		background: var(--ph);
	}
	.chip {
		position: absolute;
		left: 12px;
		right: 12px;
		bottom: 12px;
		width: fit-content;
		max-width: calc(100% - 24px);
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 6px 12px;
		border-radius: 999px;
		background: var(--sf);
		color: var(--ink2);
		font-size: 15px;
		font-weight: 600;
		line-height: 1.3;
	}
	.chip :global(svg) {
		flex-shrink: 0;
	}
</style>
