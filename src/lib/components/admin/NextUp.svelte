<script lang="ts">
	// The next service day at a glance: how many jobs have a name and which are still open.
	// Who has said "I'll be there" is the card beside it (ConfirmCard).
	import { SLOT_INFO, serviceWords } from '#lib/admin-info.js';
	import { Badge, Card, ListRow } from '#lib/components/ui/index.js';
	import type { GapSlot, WeekStat } from '#lib/server/admin-data.js';
	import Icon from '../Icon.svelte';

	let {
		week,
		day,
		gaps,
		class: extra = ''
	}: {
		week: WeekStat | null;
		/** The date in words. */
		day: string;
		gaps: GapSlot[];
		class?: string;
	} = $props();
</script>

<Card
	tour="admin-next-up"
	class={extra}
	sem="next-up"
	title={week ? `Next up, ${day}` : 'Next up'}
	figure={week ? `${week.filled} of ${week.needed} filled` : undefined}
	figureTone={week && week.open === 0 ? 'ok' : 'default'}
	link={{
		href: week ? `/admin/schedule#week-${week.date}` : '/admin/schedule',
		label: 'Schedule'
	}}
	pad="flush"
>
	{#if !week}
		<p class="line">No Sundays in the rota copy yet. They show after the next sync.</p>
	{:else if gaps.length === 0}
		<p class="line">
			<Icon name="check" size={24} />
			<strong>Every job has a name</strong>
		</p>
	{:else}
		<ul class="ui-list" aria-label="Open jobs">
			{#each gaps as g (`${g.id}:${g.slot}`)}
				<ListRow
					title={SLOT_INFO[g.slot].job}
					meta="{serviceWords(SLOT_INFO[g.slot].service)}. {g.request?.status === 'open'
						? `${g.request.asked} has been asked`
						: 'Nobody yet'}"
				>
					{#snippet trailing()}
						<Badge tone="warn">Open</Badge>
					{/snippet}
				</ListRow>
			{/each}
		</ul>
	{/if}
</Card>

<style>
	.line {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		margin: 0;
		padding: var(--s-4) var(--s-5);
		color: var(--ink2);
	}
	.line :global(svg) {
		color: var(--ok);
	}
</style>
