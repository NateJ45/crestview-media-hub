<!--
  A meeting's leading cell: the day as a large number over its weekday and month, then the
  time and place in grey, then the title. A meeting with no day says so in words.
-->
<script lang="ts">
	let {
		day,
		when,
		title
	}: { day: { no: string; words: string } | null; when: string; title: string } = $props();
</script>

<span class="mrow">
	{#if day}
		<span class="day" aria-hidden="true">
			<span class="no">{day.no}</span>
			<span class="wk">{day.words}</span>
		</span>
	{:else}
		<span class="day nodate" aria-hidden="true">No day</span>
	{/if}
	<span class="text">
		{#if when}<span class="when">{when}</span>{/if}
		<span class="name">{title}</span>
	</span>
</span>

<style>
	.mrow {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-width: 0;
	}
	.day {
		display: grid;
		justify-items: center;
		min-width: var(--s-10);
		line-height: var(--lh-none);
	}
	.no {
		font-size: var(--t-xl);
		font-weight: var(--w-semi);
		line-height: var(--lh-tight);
	}
	.wk,
	.nodate {
		font-size: var(--t-xs);
		color: var(--ink3);
	}
	.text {
		display: grid;
		min-width: 0;
	}
	.when {
		font-size: var(--t-sm);
		color: var(--ink3);
	}
	.name {
		font-weight: var(--w-medium);
	}
</style>
