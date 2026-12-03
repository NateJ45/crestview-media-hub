<script lang="ts">
	// The youth account's calm word beside a card: Waiting for a check, Needs a change, Approved
	// or Taken down. Icon, hue and word come from semantics.ts; never red, never alone.
	import IconTile from '../ui/IconTile.svelte';
	import { sem } from '#lib/semantics.js';
	import { youthStatusKey } from '#lib/social-youth.js';

	let {
		post
	}: {
		post: {
			state: string;
			checkAsked: boolean;
			approved: boolean;
			takenDown: boolean;
			changeNote: string;
		};
	} = $props();

	const key = $derived(youthStatusKey(post));
</script>

{#if key}
	<span class="ys">
		<IconTile sem={key} size="sm" />
		<span>{sem(key).label}</span>
	</span>
{/if}

<style>
	.ys {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-width: 0;
		color: var(--ink);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
</style>
