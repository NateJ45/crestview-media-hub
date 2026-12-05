<script lang="ts">
	// One person in a voice call (docs/REFERENCE.md "Team chat", "Voice"; DESIGN.md "Chat"): their avatar with a
	// ring while they speak, the first name, and "Muted" as a word beside an icon. The ring is an
	// outline that fades in and out with motion, and simply shows or hides under reduced motion;
	// either way "speaking" is in the words a screen reader hears.
	import Icon from '../Icon.svelte';
	import ChatAvatar from './ChatAvatar.svelte';

	let {
		name,
		muted = false,
		speaking = false,
		me = false
	}: { name: string; muted?: boolean; speaking?: boolean; me?: boolean } = $props();
</script>

<span class="vp">
	<span class="ring" class:on={speaking}><ChatAvatar {name} /></span>
	<span class="nm">
		{name}{#if me}<span class="you">(you)</span>{/if}
	</span>
	{#if speaking}<span class="visually-hidden">, speaking</span>{/if}
	{#if muted}
		<span class="mu">
			<Icon name="mic-off" size={14} stroke={2.2} /><span class="mw">Muted</span>
		</span>
	{/if}
</span>

<style>
	.vp {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--s-10);
		min-width: 0;
	}
	.ring {
		display: inline-flex;
		flex: none;
		border-radius: var(--r-pill);
		outline: var(--ring-w-2) solid transparent;
		outline-offset: var(--ring-w-1);
	}
	.ring.on {
		outline-color: var(--acc);
	}
	@media (prefers-reduced-motion: no-preference) {
		.ring {
			transition: outline-color var(--dur-1) var(--ease-out);
		}
	}
	.nm {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.you {
		margin-inline-start: var(--s-1);
		color: var(--ink2);
		font-weight: var(--w-regular);
	}
	.mu {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		flex: none;
		color: var(--ink2);
		font-size: var(--t-xs);
	}
</style>
