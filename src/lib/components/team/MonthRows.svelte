<script lang="ts" generics="T extends { date: string }">
	// Dated things laid out as a calendar reads: one headed row a month, five columns from 640px
	// so the first Sunday of every month sits under the first Sunday of the one before, and a
	// plain list of rows on a phone. The caller draws each item (DESIGN.md "Volunteer forms").
	import type { Snippet } from 'svelte';

	let {
		items,
		item,
		label,
		tour
	}: {
		items: T[];
		item: Snippet<[T]>;
		/** Names the whole set for a screen reader ("The next Sundays"). */
		label: string;
		tour?: string;
	} = $props();

	const monthName = (iso: string) =>
		new Date(`${iso.slice(0, 7)}-15T12:00:00Z`).toLocaleDateString('en-US', {
			month: 'long',
			timeZone: 'UTC'
		});
	const months = $derived.by(() => {
		const out: { key: string; name: string; items: T[] }[] = [];
		for (const it of items) {
			const key = it.date.slice(0, 7);
			const last = out[out.length - 1];
			if (last && last.key === key) last.items.push(it);
			else out.push({ key, name: monthName(it.date), items: [it] });
		}
		return out;
	});
</script>

<div class="months" role="group" aria-label={label} data-tour={tour}>
	{#each months as m (m.key)}
		<section class="month" aria-labelledby="mr-{m.key}">
			<h3 class="name" id="mr-{m.key}">{m.name}</h3>
			<ul class="row">
				{#each m.items as it (it.date)}
					<li>{@render item(it)}</li>
				{/each}
			</ul>
		</section>
	{/each}
</div>

<style>
	.months {
		display: grid;
		gap: var(--s-4);
		min-width: 0;
	}
	.month {
		display: grid;
		gap: var(--s-2);
		min-width: 0;
	}
	.name {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.row {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.row > li {
		display: flex;
		min-width: 0;
	}
	@media (min-width: 640px) {
		.row {
			grid-template-columns: repeat(5, minmax(0, 1fr));
		}
	}
</style>
