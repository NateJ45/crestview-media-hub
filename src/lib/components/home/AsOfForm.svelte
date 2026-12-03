<script lang="ts">
	// "Show this home as of": a coordinator opens the home at another church time. A plain GET,
	// so it reads and writes nothing (docs/DESIGN.md "Sunday mode").
	import { Button } from '../ui/index.js';
	import { atValue } from '#lib/home/preview.js';

	let { value = '' }: { value?: string } = $props();
</script>

<form class="as-of" method="GET" action="/my">
	<label for="home-at">Show this home as of</label>
	<input
		id="home-at"
		class="at-input"
		type="datetime-local"
		name="at"
		value={atValue(value)}
		required
	/>
	<Button type="submit" variant="secondary" size="sm">Show</Button>
</form>

<style>
	.as-of {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.at-input {
		min-height: var(--control, 40px);
		padding: 0 var(--s-3);
		border: 1px solid var(--edge);
		border-radius: var(--r-sm);
		background: var(--panel);
		color: var(--ink);
		font: inherit;
	}
</style>
