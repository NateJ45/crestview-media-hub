<script lang="ts">
	// A kind's plain icon (the calmer hub: no tinted tile). Decorative: the kind's word is always written beside it.
	import Icon from '../Icon.svelte';
	import { kindMeta, type ForYouKind } from '#lib/notices.js';

	let { kind, size = 36 }: { kind: ForYouKind; size?: number } = $props();
	const m = $derived(kindMeta(kind));
</script>

<span class="ni" aria-hidden="true" style:width="{size}px" style:height="{size}px">
	<Icon name={m.icon} size={Math.round(size * 0.55)} stroke={2.2} />
</span>

<style>
	.ni {
		flex: none;
		display: grid;
		place-items: center;
		color: var(--ink2);
	}
</style>
