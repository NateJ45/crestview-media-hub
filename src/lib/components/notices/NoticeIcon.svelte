<script lang="ts">
	// A kind's coloured icon. Decorative: the kind's word is always written beside it.
	import Icon from '../Icon.svelte';
	import { kindMeta, type ForYouKind } from '#lib/notices.js';

	let { kind, size = 36 }: { kind: ForYouKind; size?: number } = $props();
	const m = $derived(kindMeta(kind));
</script>

<span
	class="ni"
	aria-hidden="true"
	style:--c="var(--{m.tone})"
	style:--cbg="var(--{m.tone}bg)"
	style:width="{size}px"
	style:height="{size}px"
>
	<Icon name={m.icon} size={Math.round(size * 0.55)} stroke={2.2} />
</span>

<style>
	.ni {
		flex: none;
		display: grid;
		place-items: center;
		border-radius: var(--r-sm);
		background: var(--cbg);
		color: var(--c);
	}
</style>
