<script lang="ts">
	// The daily verse editor's preview: today's verse as the greeting shows it, then the order
	// the rest come in, one a day.
	import DailyVerse from '#lib/components/home/DailyVerse.svelte';
	import { verseCaption, verseFor, type Verse } from '#lib/daily-verse.js';
	import { CHURCH_TZ } from '#lib/service-status.js';

	let { verses }: { verses: Verse[] } = $props();
	const today = new Intl.DateTimeFormat('en-CA', { timeZone: CHURCH_TZ }).format(new Date());
	const shown = $derived(verses.length ? verseFor(verses, today) : null);
</script>

<div class="pv">
	{#if shown}
		<p class="pv-lede">Today, beside the greeting:</p>
		<DailyVerse verse={shown} />
		<p class="pv-lede">Then one a day, in this order ({verses.length}):</p>
		<ol class="pv-list">
			{#each verses as v (v.id)}
				<li class:now={v.id === shown.id}>{verseCaption(v)}</li>
			{/each}
		</ol>
	{:else}
		<p class="pv-lede">Add a verse to see it here.</p>
	{/if}
</div>

<style>
	.pv {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		padding: var(--s-4);
		font-size: var(--t-base);
	}
	.pv-lede {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.pv-list {
		margin: 0;
		padding-left: var(--s-5);
		color: var(--ink2);
		font-size: var(--t-sm);
		columns: 2 12rem;
	}
	.now {
		color: var(--ink);
		font-weight: var(--w-semi);
	}
</style>
