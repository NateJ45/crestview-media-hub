<script lang="ts">
	// One emoji: a Unicode character as text, or a team emoji written `:code:` drawn as its picture
	// from the shelf (an unknown code stays as typed). Pictures are decorative here: the button or
	// chip around them carries the name.
	import { page } from '$app/state';
	import type { Shelf } from '#lib/chat-ui.js';

	let { value, label }: { value: string; label?: string } = $props();

	const shelf = $derived(page.data.shelf as Shelf | undefined);
	const team = $derived.by(() => {
		const code = /^:([a-z0-9_]{2,24}):$/.exec(value)?.[1];
		return code ? (shelf?.emoji.find((e) => e.code === code) ?? null) : null;
	});
</script>

{#if team}
	<img class="pic" src={team.url} alt={label ?? ''} draggable="false" />
{:else}
	<span class="chr" aria-hidden={label ? undefined : 'true'}>{value}</span>
{/if}

<style>
	.pic {
		display: inline-block;
		width: 1.25em;
		height: 1.25em;
		object-fit: contain;
		vertical-align: -0.25em;
	}
	.chr {
		line-height: var(--lh-none);
	}
</style>
