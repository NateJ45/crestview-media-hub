<script lang="ts">
	// "Your events" on My Sundays: the events off the Sunday grid this person holds a place on
	// (docs/REFERENCE.md "Events rota"), soonest first, each a link to the event on /my/events. Their own
	// roles only, never who else is on it. Nothing to show draws nothing.
	import { Card, ListRow } from '#lib/components/ui/index.js';
	import { fmtDay } from '#lib/components/health/dates.js';
	import { clockWords } from '#lib/meetings.js';

	let {
		events
	}: {
		events: {
			id: string;
			title: string;
			date: string;
			start: string;
			place: string;
			roles: string[];
		}[];
	} = $props();
</script>

{#if events.length}
	<Card
		sem="next-sundays"
		title="Your events"
		figure={`${events.length}`}
		link={{ href: '/my/events?tab=mine', label: 'All events' }}
		pad="flush"
	>
		<ul class="ui-list">
			{#each events as e (e.id)}
				<ListRow
					title={e.title}
					meta={`${fmtDay(e.date)}, ${clockWords(e.start)}${e.place ? `. ${e.place}` : ''}. ${e.roles.join(', ')}`}
					href={`/my/events?tab=mine&open=${e.id}`}
				/>
			{/each}
		</ul>
	</Card>
{/if}
