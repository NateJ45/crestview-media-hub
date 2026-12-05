<script lang="ts">
	// A chat person's round initial, tinted per first name (`toneOf`, never a status hue). The
	// `presence` slot is drawn only when a value is given: presence is a later step, so today every
	// caller leaves it out. A presence dot always carries words for screen readers.
	import { toneOf } from '#lib/chat-ui.js';

	let {
		name,
		size = 'md',
		presence = null
	}: {
		name: string;
		size?: 'sm' | 'md' | 'lg';
		/** Later: 'here' or 'away'. Null draws no dot. */
		presence?: 'here' | 'away' | null;
	} = $props();
</script>

<span class="av {size}" data-hue={toneOf(name)} aria-hidden={presence ? undefined : 'true'}>
	<span class="ini" aria-hidden="true">{name.slice(0, 1)}</span>
	{#if presence}
		<span class="dot" class:away={presence === 'away'}>
			<span class="visually-hidden">{presence === 'here' ? 'Here now' : 'Away'}</span>
		</span>
	{/if}
</span>

<style>
	.av {
		position: relative;
		flex: none;
		display: inline-grid;
		place-items: center;
		width: var(--s-8);
		height: var(--s-8);
		border-radius: var(--r-pill);
		background: var(--huebg);
		color: var(--hue);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		line-height: var(--lh-none);
		text-transform: uppercase;
	}
	.sm {
		width: var(--s-6);
		height: var(--s-6);
		font-size: var(--t-xs);
	}
	.lg {
		width: var(--s-16);
		height: var(--s-16);
		font-size: var(--t-xl);
	}
	.dot {
		position: absolute;
		inset-inline-end: calc(var(--s-h) * -1);
		bottom: calc(var(--s-h) * -1);
		width: var(--s-3);
		height: var(--s-3);
		border-radius: var(--r-pill);
		background: var(--acc);
		box-shadow: 0 0 0 var(--ring-w-2) var(--card);
	}
	.dot.away {
		background: var(--ink3);
	}
</style>
