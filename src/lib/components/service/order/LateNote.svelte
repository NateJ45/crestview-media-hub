<script lang="ts">
	// A change made after the late hour, over the order (DESIGN.md "The order list"): what changed,
	// "Seen it" for someone on the service, and for leaders who has and has not. It never blocks
	// anything. The same press is in the person's notifications.
	import { Button } from '#lib/components/ui/index.js';
	import Icon from '#lib/components/Icon.svelte';
	import { rise } from '#lib/motion.js';
	import type { LateChange } from '#lib/order-late.js';
	import { receivedLabel } from '#lib/worship.js';

	let {
		late,
		busy = false,
		onseen
	}: { late: LateChange; busy?: boolean; onseen: () => void } = $props();

	const seen = $derived(late.people?.filter((p) => p.seen).length ?? 0);
</script>

<section class="late" aria-labelledby="late-h" in:rise={{ y: 4, duration: 160 }}>
	<div class="head">
		<h2 id="late-h"><Icon name="clock" size={18} />Changed late</h2>
		<p>{receivedLabel(late.at)}</p>
	</div>
	<ul>
		{#each late.words as w, i (i)}<li>{w}</li>{/each}
	</ul>
	{#if late.ask}
		<div class="act">
			<Button {busy} busyLabel="Saving" onclick={onseen}>Seen it</Button>
			<p>It tells the leaders you have read this.</p>
		</div>
	{:else if late.seen}
		<p class="done"><Icon name="check" size={18} />You have seen it.</p>
	{/if}
	{#if late.people?.length}
		<details>
			<summary>Seen by {seen} of {late.people.length}</summary>
			<ul class="people">
				{#each late.people as p, i (i)}
					<li>
						<span>{p.name}</span>
						<span class="said">
							{#if p.seen}<Icon name="check" size={16} />{/if}{p.seen ? 'Seen it' : 'Not yet'}
						</span>
					</li>
				{/each}
			</ul>
		</details>
	{/if}
</section>

<style>
	.late {
		display: grid;
		gap: var(--s-2);
		min-width: 0;
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--warnbg);
		color: var(--ink);
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 var(--s-3);
	}
	h2,
	.done {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		font-size: var(--t-base);
		font-weight: var(--w-bold);
	}
	.done {
		font-size: var(--t-sm);
	}
	p {
		margin: 0;
		font-size: var(--t-sm);
	}
	ul {
		display: grid;
		gap: var(--s-1);
		margin: 0;
		padding-inline-start: var(--s-5);
		overflow-wrap: anywhere;
	}
	.act {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-2) var(--s-3);
	}
	summary {
		display: flex;
		align-items: center;
		min-height: var(--tap);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		cursor: pointer;
	}
	summary:focus-visible {
		outline: var(--ring-w-2) solid var(--acc);
		outline-offset: var(--ring-w-2);
	}
	.people {
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 11rem), max-content));
		column-gap: var(--s-6);
		padding: 0;
		list-style: none;
	}
	.people li {
		display: flex;
		justify-content: space-between;
		gap: var(--s-3);
		font-size: var(--t-sm);
	}
	.said {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
	}
</style>
