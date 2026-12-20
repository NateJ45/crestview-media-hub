<script lang="ts">
	// "What lands in your calendar": the reader's own next Sunday drawn the way a calendar app
	// lists an event (a colour bar, the job, the day and time, when to arrive, the room), so
	// subscribing shows what it gives before anyone presses it. Their own jobs only; with no job
	// ahead it says so in one calm line (DESIGN.md "Your calendar").
	import { heldWordsOn } from '#lib/service-words.js';
	import { dateTile, dayDate, jobWords, withAmPm } from '#lib/team.js';
	import DateTile from './DateTile.svelte';

	type Job = {
		role: string;
		service: string;
		time: string | null;
		arrive: string | null;
		room: string;
	};

	let {
		next,
		after = true
	}: {
		next: { date: string; special: boolean; note: string; jobs: Job[] } | null;
		/** The line about the Sundays after it: off where the event is shown on its own. */
		after?: boolean;
	} = $props();

	const first = $derived(next?.jobs[0]);
	const rooms = $derived([...new Set((next?.jobs ?? []).map((j) => j.room).filter(Boolean))]);
</script>

{#if next && first}
	<div class="event">
		<DateTile date={next.date} />
		<div class="words">
			<strong>{heldWordsOn(next.jobs, next)}</strong>
			<span>
				{dayDate(next.date)}{first.time ? `, ${withAmPm(first.time)}` : ''}
			</span>
			{#if first.arrive}<span>Arrive by {withAmPm(first.arrive)}</span>{/if}
			{#if !first.time && next.note}<span>{next.note}</span>{/if}
			{#if rooms.length}<span>{rooms.join(' and ')}</span>{/if}
		</div>
	</div>
	{#if after}
		<p class="after">
			Then every {dateTile(next.date).weekday === 'Sunday' ? 'Sunday' : 'service'} you are on after it.
			A swap or a change on the rota moves the event by itself.
		</p>
	{/if}
{:else if after}
	<p class="after">
		You have no job coming up, so there is nothing to show yet. Subscribe now and your next Sunday
		appears as soon as you are on the rota.
	</p>
{/if}

<style>
	.event {
		display: flex;
		align-items: flex-start;
		gap: var(--s-3);
		padding: var(--s-3);
		border-radius: var(--r-sm);
		background: var(--accbg);
		box-shadow: inset 3px 0 0 var(--acc);
	}
	.words {
		display: grid;
		gap: var(--s-h);
		min-width: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.words strong {
		color: var(--ink);
		font-size: var(--t-base);
	}
	.after {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
