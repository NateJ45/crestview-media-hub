<script lang="ts">
	// The second column beside "What went well" on a volunteer's own recap: their other recent
	// Sundays (own part only) and the three places people go next. Fills the panel beside the
	// recap instead of leaving it empty. Placeholder-free: dates and links only.
	import { Card, ListRow } from '../ui/index.js';
	import { longDate } from '#lib/team.js';

	let { earlier = [] }: { earlier?: { date: string; jobs: string }[] } = $props();
</script>

<Card title="Where next" sem="next-sundays" pad="flush">
	<ul class="ui-list">
		<ListRow
			title="Your next Sundays"
			meta="Dates, jobs and who is beside you"
			href="/my"
			sem="my-sundays"
		/>
		<ListRow
			title="Practice a drill"
			meta="Short warm-ups, only you see the scores"
			href="/my/learn/practice"
			sem="learning"
		/>
		<ListRow
			title="Your progress"
			meta="Level, badges and thanks"
			href="/my/learn/progress"
			sem="progress"
		/>
		{#each earlier as e (e.date)}
			<ListRow title={longDate(e.date)} meta={e.jobs} href="/my/recap/{e.date}" sem="recap" />
		{/each}
	</ul>
</Card>
