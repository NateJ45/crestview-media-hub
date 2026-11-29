<script lang="ts">
	// Text with the hit words emphasised: the string is split, never turned into HTML.
	import { markSegments } from '#lib/wiki/reader.js';

	let { text, marks }: { text: string; marks: [number, number][] } = $props();
</script>

{#each markSegments(text, marks) as s, i (i)}{#if s.mark}<mark>
			{s.text}
		</mark>{:else}{s.text}{/if}{/each}

<style>
	mark {
		background: var(--warnbg);
		color: var(--ink);
		font-weight: 700;
		border-radius: 3px;
		box-shadow: 0 1px 0 var(--warn);
		padding: 0 1px;
	}
</style>
