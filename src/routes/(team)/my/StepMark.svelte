<script lang="ts">
	// A step's marker: its number while to do, a green tick once done. The tick pops in
	// when it changes (scale plus fade, under 300ms); reduced motion shows it still.
	import Icon from '#lib/components/Icon.svelte';

	let { done, n }: { done: boolean; n?: number } = $props();
</script>

<span class="mark" class:done aria-hidden="true">
	{#if done}
		<span class="pop"><Icon name="check" size={22} stroke={2.8} /></span>
	{:else if n !== undefined}
		<span class="n">{n}</span>
	{/if}
</span>

<style>
	.mark {
		flex-shrink: 0;
		width: 40px;
		height: 40px;
		border-radius: var(--r-pill);
		display: inline-flex;
		align-items: center;
		justify-content: center;
		background: var(--sf);
		color: var(--ink2);
		box-shadow: inset 0 0 0 2px var(--ln2);
		font-weight: 700;
		font-size: 18px;
		transition:
			background-color var(--dur-2) var(--ease-out),
			box-shadow var(--dur-2) var(--ease-out);
	}
	.done {
		background: var(--ok);
		color: var(--sf);
		box-shadow: none;
	}
	.pop {
		display: inline-flex;
		animation: pop var(--dur-3) var(--ease-spring) both;
	}
	@keyframes pop {
		from {
			transform: scale(0.4);
			opacity: 0;
		}
		to {
			transform: scale(1);
			opacity: 1;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.pop {
			animation: none;
		}
	}
</style>
