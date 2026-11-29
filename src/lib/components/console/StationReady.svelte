<script lang="ts">
	// The short "Station ready" moment when the last step of a checklist is ticked: a pill that
	// rises in, says so in words, and goes. Colour (state green) is beside the words and the tick.
	import Icon from '../Icon.svelte';
	import { rise } from '#lib/motion.js';
</script>

<p class="ready" role="status" in:rise out:rise={{ duration: 120 }}>
	<Icon name="check" size={22} stroke={2.8} />Station ready
</p>

<style>
	.ready {
		margin: var(--s-2) 0 0;
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		padding: var(--s-2) var(--s-4);
		border-radius: var(--r-pill);
		background: var(--okbg);
		color: var(--ok);
		font-weight: 700;
		box-shadow: 0 0 0 2px var(--ok);
	}
</style>
