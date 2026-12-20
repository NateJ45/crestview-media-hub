<script lang="ts">
	// "This week" at the top of the leaders' recap: three report numbers with their change in
	// words, and the first three "Worth a look" items, each a link. Counts only, no names
	// (`weekStrip`, recap-week.ts). It empties calmly.
	import { Card, KpiStrip, ListRow } from '../ui/index.js';
	import type { WeekStrip } from '#lib/recap-week.js';
	import { plural } from '#lib/format.js';

	let { week }: { week: WeekStrip } = $props();
</script>

<div class="week">
	<KpiStrip
		label="This week"
		items={week.numbers.map((n) => ({
			label: n.label,
			value: n.value,
			hint: n.change || undefined,
			href: '/admin/report'
		}))}
	/>
	<Card
		title="Worth a look"
		sem="people"
		figure={week.total ? plural(week.total, 'thing') : undefined}
		link={{ href: '/admin/report?show=health', label: 'Rota health' }}
		pad={week.items.length ? 'flush' : 'line'}
	>
		{#if week.items.length === 0}
			<p class="none">Nothing to look at.</p>
		{:else}
			<ul class="ui-list">
				{#each week.items as i, n (n)}
					<ListRow title={i.title} meta={i.meta} href={i.href} />
				{/each}
			</ul>
		{/if}
	</Card>
</div>

<style>
	.week {
		display: grid;
		gap: var(--gutter, var(--s-3));
	}
	.none {
		margin: 0;
		color: var(--ink2);
	}
</style>
