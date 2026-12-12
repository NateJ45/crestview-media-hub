<script lang="ts">
	// The slim bar at the top of Chat when the connection is not whole (docs/REFERENCE.md "Team chat",
	// "Connection"): "Reconnecting" once the room's socket has been gone for three seconds, and a
	// calm offline line while the browser itself is offline. Neutral words and ink, never red: the
	// words are the signal. It leaves by itself when the connection is back, and the room reads once
	// more and sends whatever waited (the queue is in memory; chat-queue.ts).
	import { connection } from '#lib/chat-connection.svelte.js';
	import { expand } from '#lib/motion.js';
	import Icon from '../Icon.svelte';
</script>

{#if connection.bar}
	<div class="bar" role="status" transition:expand>
		<Icon name="clock" size={14} />
		{#if connection.bar === 'offline'}
			<span>You're offline. Messages will send when you're back.</span>
		{:else}
			<span>Reconnecting…</span>
		{/if}
	</div>
{/if}

<style>
	.bar {
		grid-column: 1 / -1;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--s-2);
		min-height: var(--s-8);
		padding: var(--s-1) var(--s-3);
		border-bottom: 1px solid var(--ln); /* raw-ok: a hairline under the slim bar */
		background: var(--sf2);
		color: var(--ink);
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
		text-align: center;
	}
</style>
