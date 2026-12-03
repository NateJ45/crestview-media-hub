<script lang="ts">
	// The "System" strip at the top of Logs: the rota check and the daily backup, each a word chip
	// (Up to date, Checking, Late) beside a sentence. Display only; amber at most, never red, and
	// the word always carries the meaning (docs/DESIGN.md "Logs and history").
	import StatusChip from '../ui/StatusChip.svelte';
	import type { SystemChip } from '#lib/history-words.js';

	let { chips }: { chips: SystemChip[] } = $props();
</script>

<section class="sys" aria-label="System">
	<h2 class="h">System</h2>
	<ul>
		{#each chips as c (c.key)}
			<li>
				<StatusChip label={c.word} tone={c.tone === 'neutral' ? 'neutral' : c.tone} />
				<span class="t">{c.words}</span>
			</li>
		{/each}
	</ul>
</section>

<style>
	.sys {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-4);
		margin-bottom: var(--s-4);
	}
	.h {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	ul {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2) var(--s-4);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-width: 0;
	}
	.t {
		font-size: var(--t-sm);
		color: var(--ink2);
	}
</style>
