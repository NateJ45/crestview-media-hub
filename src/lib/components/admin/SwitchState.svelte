<script module lang="ts">
	export type Look = 'on' | 'off' | 'waiting';
</script>

<script lang="ts">
	// One switch's state on Switches ("What's switched on"): an icon and a word in a chip that
	// links to the group that changes it. Off is neutral, never red; the word is always there.
	import Icon from '#lib/components/Icon.svelte';

	let { look, word, href, name }: { look: Look; word: string; href: string; name: string } =
		$props();

	const LOOK = {
		on: { icon: 'check', hue: 'ok' },
		waiting: { icon: 'clock', hue: 'warn' },
		off: { icon: 'clock', hue: 'neutral' }
	} as const;
</script>

<a class="state" {href} data-hue={LOOK[look].hue}>
	<Icon name={LOOK[look].icon} size={14} stroke={2.4} />{word}
	<span class="visually-hidden">, go to {name}</span>
</a>

<style>
	.state {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		min-height: var(--btn-h-sm);
		padding: var(--s-h) var(--s-3);
		border-radius: var(--r-pill);
		background: var(--huebg);
		color: var(--ink);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		text-decoration: none;
		white-space: nowrap;
		transition: box-shadow var(--dur-2) var(--ease-out);
	}
	.state:hover,
	.state:focus-visible {
		box-shadow: inset 0 0 0 1px var(--hue); /* raw-ok: ring in the state hue, the rings are fixed colours */
	}
	.state :global(svg) {
		color: var(--hue);
	}
</style>
