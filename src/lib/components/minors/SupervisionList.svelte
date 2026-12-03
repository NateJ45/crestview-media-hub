<script lang="ts">
	// "Check supervision" (the heading): a prompt for a person to decide about. Calm (never red), no policy
	// words, and each line links to where the day is looked after.
	import { IconTile, ListRow } from '../ui/index.js';
	import type { SupervisionFlag } from '#lib/minors.js';

	let { flags, link = true }: { flags: SupervisionFlag[]; link?: boolean } = $props();

	const hrefOf = (f: SupervisionFlag) =>
		f.kind === 'pair'
			? `/admin/people/${encodeURIComponent(f.people[0])}#first-sunday`
			: f.kind === 'event'
				? `/admin/events?crew=${encodeURIComponent(f.event ?? '')}`
				: `/admin/schedule#week-${f.date}`;
	const titleOf = (f: SupervisionFlag) =>
		f.kind === 'pair' ? 'First Sunday pairing' : f.kind === 'event' ? 'On an event' : 'On the rota';
</script>

<ul class="ui-list">
	{#each flags as f (f.key)}
		<ListRow title={titleOf(f)} meta={f.text} href={link ? hrefOf(f) : undefined}>
			{#snippet leading()}<IconTile sem="supervision" size="sm" />{/snippet}
		</ListRow>
	{/each}
</ul>
