<script lang="ts">
	// What is wrong with this screen, in the top rail; silent otherwise (the quiet frame,
	// DESIGN.md "Top rail"). The one thing it says: the realtime link is down, so changes are not
	// arriving. Words always; the dot is extra. The status region is always there, so the words
	// are read out when they appear.
	import { adminLive } from '#lib/live-context.js';

	const live = adminLive();
	const offline = $derived(live?.status === 'offline');
</script>

<div role="status" class="status">
	{#if offline}
		<span
			class="sync"
			data-tour="sync-state"
			title="This screen is not getting changes as they happen. It catches up when it reconnects."
		>
			<span class="dot" aria-hidden="true"></span>
			<span class="word">Offline<span class="visually-hidden">, trying again</span></span>
		</span>
	{/if}
</div>

<style>
	.status {
		flex: none;
	}
	.sync {
		display: flex;
		align-items: center;
		gap: var(--s-1h);
		color: var(--ink);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		white-space: nowrap;
	}
	.dot {
		flex: none;
		width: 10px;
		height: 10px;
		border-radius: var(--r-pill);
		background: var(--warn);
	}
</style>
