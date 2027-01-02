<script lang="ts">
	import { scheduleWeek } from '#lib/schedule-link.js';
	import { firstSundayHref } from '#lib/first-sunday.js';
	// "Check supervision" (the heading): a prompt for a person to decide about. Calm (never red), no policy
	// words, and each line links to where the day is looked after.
	import { IconTile, ListRow } from '../ui/index.js';
	import type { SupervisionFlag } from '#lib/minors.js';

	let { flags, link = true }: { flags: SupervisionFlag[]; link?: boolean } = $props();

	const hrefOf = (f: SupervisionFlag) =>
		f.kind === 'pair'
			? firstSundayHref(f.people[0])
			: f.kind === 'event'
				? `/my/events?crew=${encodeURIComponent(f.event ?? '')}`
				: scheduleWeek(f.date);
	const titleOf = (f: SupervisionFlag) =>
		f.kind === 'pair'
			? 'First Sunday pairing'
			: f.kind === 'event'
				? 'On an event'
				: 'On the schedule';
</script>

<ul class="ui-list">
	{#each flags as f (f.key)}
		<ListRow title={titleOf(f)} meta={f.text} href={link ? hrefOf(f) : undefined}>
			{#snippet leading()}<IconTile sem="supervision" size="sm" />{/snippet}
		</ListRow>
	{/each}
</ul>
